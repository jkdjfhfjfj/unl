(function () {
    'use strict';

    const root = document.getElementById('futures-page');
    if (!root) return;

    const text = window.FUTURES_MESSAGES || {};
    const query = (selector, scope) => (scope || document).querySelector(selector);
    const queryAll = (selector, scope) => Array.from((scope || document).querySelectorAll(selector));
    const number = value => {
        const parsed = Number(value);
        return Number.isFinite(parsed) ? parsed : 0;
    };
    const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
    const parseJsonElement = (id, fallback) => {
        const node = document.getElementById(id);
        if (!node) return fallback;
        try {
            const value = JSON.parse(node.textContent || '');
            return value == null ? fallback : value;
        } catch (error) {
            return fallback;
        }
    };
    const storage = {
        get(key, fallback) {
            try {
                const value = window.localStorage.getItem(key);
                return value == null ? fallback : value;
            } catch (error) {
                return fallback;
            }
        },
        set(key, value) {
            try {
                window.localStorage.setItem(key, String(value));
            } catch (error) {
                // Storage is an optional UI convenience.
            }
        }
    };

    const FuturesState = {
        authorized: root.dataset.authorized === 'true',
        selectedSymbol: (root.dataset.symbol || 'BTCUSDT').toUpperCase(),
        baseAsset: root.dataset.baseAsset || 'BTC',
        quoteAsset: root.dataset.quoteAsset || 'USDT',
        contracts: [],
        market: null,
        markPrice: number(query('[data-market-mark]')?.textContent),
        indexPrice: 0,
        referenceIndexPrice: 0,
        lastPrice: number(query('[data-market-last]')?.textContent),
        orderBook: {asks: [], bids: []},
        recentTrades: [],
        account: null,
        positions: [],
        openOrders: [],
        orderHistory: [],
        tradeHistory: [],
        transfers: [],
        selectedLeverage: 10,
        marginMode: 'ISOLATED',
        positionMode: 'ONE_WAY',
        orderType: 'MARKET',
        timeInForce: 'GTC',
        orderUnit: 'BASE',
        connectionStatus: 'connecting',
        capabilities: {
            maxLeverage: 50,
            marginModes: ['ISOLATED'],
            orderTypes: ['MARKET', 'LIMIT', 'STOP_MARKET', 'STOP_LIMIT', 'TAKE_PROFIT_MARKET', 'TAKE_PROFIT_LIMIT'],
            positionModes: ['ONE_WAY'],
            fundingEnabled: false,
            websocketEnabled: false
        },
        interval: storage.get('futures.chart.interval', '1d'),
        chartStyle: storage.get('futures.chart.style', 'candle_solid'),
        chart: null,
        chartData: [],
        chartLoadInFlight: false,
        chartIndicators: new Map(),
        chartSocket: null,
        stablePump: number(root.dataset.stablePump),
        fastPumps: parseJsonElement('futures-fast-pumps', []),
        activePumps: parseJsonElement('futures-active-pumps', []),
        fastPumpsEndTime: number(root.dataset.fastPumpsEndTime) || -1,
        serverOffsetSeconds: 0,
        marketRequestInFlight: false,
        privateRequestInFlight: false,
        marketUpdatedAt: 0,
        activePosition: null,
        pendingOrder: null,
        contractScope: 'all',
        favoriteSymbols: new Set((storage.get('futures.favoriteSymbols', '') || '').split(',').filter(Boolean)),
        bookMode: 'both',
        bookStep: 0,
        externalApiBase: 'https://api.binance.com'
    };
    window.FuturesState = FuturesState;

    class FuturesApiAdapter {
        async request(path, options) {
            const requestOptions = Object.assign({
                credentials: 'same-origin',
                headers: {'Accept': 'application/json'}
            }, options || {});
            if (requestOptions.body != null && typeof requestOptions.body !== 'string') {
                requestOptions.headers = Object.assign({}, requestOptions.headers, {'Content-Type': 'application/json'});
                requestOptions.body = JSON.stringify(requestOptions.body);
            }
            let response;
            try {
                response = await fetch(path, requestOptions);
            } catch (error) {
                const networkError = new Error(text.requestFailed || 'Request failed');
                networkError.code = 'NETWORK_ERROR';
                throw networkError;
            }
            if (response.redirected && /\/signin(?:[/?#]|$)/i.test(response.url || '')) {
                const authError = new Error(text.authenticationRequired || 'Authentication is required');
                authError.code = 'AUTHENTICATION_REQUIRED';
                authError.status = 401;
                throw authError;
            }
            const contentType = response.headers.get('content-type') || '';
            let payload = null;
            if (contentType.includes('application/json')) {
                payload = await response.json().catch(() => null);
            } else {
                const raw = await response.text().catch(() => '');
                payload = raw ? {message: raw} : null;
            }
            if (!response.ok) {
                const apiError = new Error(payload?.message || text.requestFailed || 'Request failed');
                apiError.code = payload?.code || ('HTTP_' + response.status);
                apiError.status = response.status;
                apiError.payload = payload;
                throw apiError;
            }
            return payload;
        }

        contracts() { return this.request('/api/futures/contracts'); }
        capabilities() { return this.request('/api/futures/capabilities'); }
        market(symbol) { return this.request('/api/futures/market/' + encodeURIComponent(symbol)); }
        async tradingStatus(symbol) {
            const normalized = String(symbol || '').toUpperCase();
            const baseAsset = normalized.endsWith('USDT') ? normalized.slice(0, -4) : normalized;
            const response = await fetch('/api/exchange/trading-status', {
                method: 'POST',
                credentials: 'same-origin',
                headers: {'Accept': 'text/plain', 'Content-Type': 'application/json'},
                body: JSON.stringify({pairs: baseAsset + '_USDT'})
            });
            if (!response.ok) throw new Error(text.requestFailed || 'Request failed');
            return response.text();
        }
        bootstrap(symbol) { return this.request('/api/futures/bootstrap?symbol=' + encodeURIComponent(symbol)); }
        account() { return this.request('/api/futures/account'); }
        positions() { return this.request('/api/futures/positions'); }
        orders(openOnly, limit) { return this.request('/api/futures/orders?openOnly=' + String(openOnly) + '&limit=' + (limit || 100)); }
        trades(limit) { return this.request('/api/futures/trades?limit=' + (limit || 100)); }
        transfers(limit) { return this.request('/api/futures/transfers?limit=' + (limit || 100)); }
        placeOrder(payload) { return this.request('/api/futures/orders', {method: 'POST', body: payload}); }
        cancelOrder(id) { return this.request('/api/futures/orders/' + encodeURIComponent(id), {method: 'DELETE'}); }
        cancelAll() { return this.request('/api/futures/orders', {method: 'DELETE'}); }
        closePosition(id, quantity) {
            const body = quantity > 0 ? {quantity: quantity} : null;
            return this.request('/api/futures/positions/' + encodeURIComponent(id) + '/close', {method: 'POST', body: body});
        }
        adjustMargin(id, direction, amount) {
            return this.request('/api/futures/positions/' + encodeURIComponent(id) + '/margin', {
                method: 'POST', body: {direction: direction, amount: amount}
            });
        }
        transfer(direction, amount) { return this.request('/api/futures/transfer', {method: 'POST', body: {direction, amount}}); }
    }

    const FuturesApi = new FuturesApiAdapter();
    window.FuturesApi = FuturesApi;

    function formatPrice(value) {
        const numeric = number(value);
        if (!numeric) return '--';
        const digits = numeric >= 1000 ? 2 : numeric >= 1 ? 4 : numeric >= .01 ? 6 : 8;
        return numeric.toLocaleString(undefined, {minimumFractionDigits: Math.min(2, digits), maximumFractionDigits: digits});
    }

    function formatAmount(value, digits) {
        const numeric = number(value);
        return numeric.toLocaleString(undefined, {minimumFractionDigits: 0, maximumFractionDigits: digits == null ? 6 : digits});
    }

    function cssValue(name, fallback) {
        const value = window.getComputedStyle(root).getPropertyValue(name).trim();
        return value || fallback;
    }

    function formatMoney(value) {
        return number(value).toLocaleString(undefined, {minimumFractionDigits: 2, maximumFractionDigits: 4});
    }

    function formatCompact(value) {
        const numeric = number(value);
        if (!numeric) return '0';
        return new Intl.NumberFormat(undefined, {notation: 'compact', maximumFractionDigits: 2}).format(numeric);
    }

    function formatPercent(value) {
        const numeric = number(value);
        return (numeric > 0 ? '+' : '') + numeric.toFixed(2) + '%';
    }

    function apiTimeMillis(value) {
        if (value == null || value === '') return 0;
        const numeric = Number(value);
        if (Number.isFinite(numeric)) return numeric > 0 && numeric < 100000000000 ? numeric * 1000 : numeric;
        const parsed = new Date(value).getTime();
        return Number.isFinite(parsed) ? parsed : 0;
    }

    function formatTime(value, dateToo) {
        if (!value) return '--';
        const date = new Date(apiTimeMillis(value));
        if (Number.isNaN(date.getTime())) return '--';
        return new Intl.DateTimeFormat(undefined, dateToo ? {
            year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit'
        } : {hour: '2-digit', minute: '2-digit', second: '2-digit'}).format(date);
    }

    function escapeHtml(value) {
        return String(value == null ? '' : value)
            .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;').replace(/'/g, '&#039;');
    }

    function setText(selector, value, scope) {
        const element = query(selector, scope);
        if (element) element.textContent = value;
    }

    function setBusy(button, busy) {
        if (!button) return;
        if (busy) {
            button.dataset.originalHtml = button.innerHTML;
            button.disabled = true;
            button.textContent = (text.loading || 'Loading') + '...';
        } else {
            button.disabled = false;
            if (button.dataset.originalHtml) button.innerHTML = button.dataset.originalHtml;
            delete button.dataset.originalHtml;
        }
    }

    function showToast(message, type) {
        return window.siteToast(message || text.requestFailed || 'Request failed', type || 'success');
    }

    function handleError(error) {
        if (error?.status === 401 || error?.code === 'AUTHENTICATION_REQUIRED') {
            openModal('auth');
            return;
        }
        showToast(error?.message || text.requestFailed || 'Request failed', 'error');
    }

    let activeModal = null;
    let modalReturnFocus = null;

    function syncViewportHeight() {
        const viewport = window.visualViewport;
        document.documentElement.style.setProperty('--futures-visual-height', (viewport ? viewport.height : window.innerHeight) + 'px');
    }

    function openModal(name) {
        const modal = query('[data-modal="' + name + '"]');
        if (!modal) return;
        if (activeModal && activeModal !== modal) closeModal(activeModal);
        modalReturnFocus = document.activeElement;
        modal.hidden = false;
        activeModal = modal;
        document.body.classList.add('futures-scroll-locked');
        syncViewportHeight();
        window.requestAnimationFrame(() => {
            const target = query('input:not([type="hidden"]), button:not([data-modal-close])', modal);
            if (target) target.focus({preventScroll: true});
        });
    }

    function closeModal(modal) {
        const target = modal || activeModal;
        if (!target) return;
        target.hidden = true;
        if (target === activeModal) activeModal = null;
        if (!activeModal && !query('[data-order-panel].is-mobile-open')) {
            document.body.classList.remove('futures-scroll-locked');
        }
        if (modalReturnFocus && typeof modalReturnFocus.focus === 'function') {
            modalReturnFocus.focus({preventScroll: true});
        }
        modalReturnFocus = null;
    }

    function requireAuthorization() {
        if (FuturesState.authorized) return true;
        openModal('auth');
        return false;
    }

    function setConnection(status) {
        FuturesState.connectionStatus = status;
        const element = query('[data-connection-state]');
        if (!element) return;
        element.dataset.connectionState = status === 'connected' ? 'live' : (status === 'error' ? 'error' : 'connecting');
        const labels = {
            connected: text.connected || 'Connected',
            connecting: text.connecting || 'Connecting',
            reconnecting: text.reconnecting || 'Reconnecting',
            stale: text.stale || 'Stale data',
            error: text.stale || 'Stale data'
        };
        setText('[data-connection-label]', labels[status] || labels.connecting, element);
        queryAll('[data-submit-side]').forEach(button => {
            button.disabled = status === 'error' || status === 'stale';
        });
    }

    function renderMarket(snapshot) {
        if (!snapshot) return;
        const previous = FuturesState.markPrice;
        FuturesState.market = snapshot;
        FuturesState.selectedSymbol = snapshot.symbol || FuturesState.selectedSymbol;
        FuturesState.baseAsset = snapshot.baseAsset || FuturesState.baseAsset;
        FuturesState.quoteAsset = snapshot.quoteAsset || FuturesState.quoteAsset;
        FuturesState.lastPrice = number(snapshot.lastPrice);
        FuturesState.markPrice = number(snapshot.markPrice || snapshot.lastPrice);
        FuturesState.indexPrice = number(snapshot.indexPrice || snapshot.markPrice || snapshot.lastPrice);
        FuturesState.referenceIndexPrice = number(snapshot.referenceIndexPrice || snapshot.indexPrice || snapshot.lastPrice);
        FuturesState.marketUpdatedAt = Date.now();
        if (snapshot.serverTime) {
            FuturesState.serverOffsetSeconds = Math.round((apiTimeMillis(snapshot.serverTime) - Date.now()) / 1000);
        }

        setText('[data-market-symbol]', FuturesState.selectedSymbol);
        setText('[data-market-last]', formatPrice(FuturesState.lastPrice));
        setText('[data-market-index-usd]', '$' + formatPrice(FuturesState.lastPrice));
        setText('[data-market-mark]', formatPrice(FuturesState.markPrice));
        setText('[data-market-index]', formatPrice(FuturesState.indexPrice));
        setText('[data-market-change]', formatPercent(snapshot.changePercent24h));
        setText('[data-market-high]', formatPrice(snapshot.highPrice24h));
        setText('[data-market-low]', formatPrice(snapshot.lowPrice24h));
        setText('[data-market-volume]', formatCompact(snapshot.quoteVolume24h) + ' ' + FuturesState.quoteAsset);
        setText('[data-market-funding]', snapshot.fundingRate == null ? '--' : formatPercent(number(snapshot.fundingRate) * 100));
        queryAll('[data-long-subtitle], [data-short-subtitle]').forEach(node => { node.textContent = FuturesState.baseAsset; });
        queryAll('[data-calc-unit], [data-close-unit]').forEach(node => { node.textContent = FuturesState.baseAsset; });
        queryAll('[data-leverage-symbol], [data-calculator-symbol], [data-confirm-symbol]').forEach(node => { node.textContent = FuturesState.selectedSymbol; });

        const priceNode = query('.futures-market-price');
        if (priceNode) priceNode.dataset.priceDirection = previous && FuturesState.markPrice < previous ? 'down' : FuturesState.markPrice > previous ? 'up' : 'flat';
        const changeNode = query('[data-market-change]');
        if (changeNode) {
            changeNode.classList.toggle('futures-positive', number(snapshot.changePercent24h) >= 0);
            changeNode.classList.toggle('futures-negative', number(snapshot.changePercent24h) < 0);
        }
        updateOrderPreview();
        renderChartPriceLines();
        ensureChartHasMarketSnapshot();
        if (FuturesState.chart && !FuturesState.chartData.length && !FuturesState.chartLoadInFlight) {
            window.setTimeout(loadChartData, 0);
        }
    }

    function updateFundingCountdown() {
        const target = FuturesState.market?.nextFundingAt;
        const element = query('[data-market-funding-countdown]');
        if (!element) return;
        if (!FuturesState.capabilities.fundingEnabled || !target) {
            element.textContent = '--:--:--';
            return;
        }
        let seconds = Math.max(0, Math.floor((apiTimeMillis(target) - Date.now()) / 1000));
        const hours = String(Math.floor(seconds / 3600)).padStart(2, '0');
        seconds %= 3600;
        const minutes = String(Math.floor(seconds / 60)).padStart(2, '0');
        const rest = String(seconds % 60).padStart(2, '0');
        element.textContent = hours + ':' + minutes + ':' + rest;
    }

    function applyCapabilities(capabilities) {
        if (!capabilities) return;
        FuturesState.capabilities = capabilities;
        const supportedTypes = new Set(capabilities.orderTypes || []);
        queryAll('[data-order-type]').forEach(button => {
            button.hidden = !supportedTypes.has(button.dataset.orderType);
        });
        if (!supportedTypes.has(FuturesState.orderType)) setOrderType(supportedTypes.has('MARKET') ? 'MARKET' : Array.from(supportedTypes)[0]);
        const maxLeverage = Math.max(1, number(capabilities.maxLeverage) || 50);
        queryAll('[data-leverage-input], [data-leverage-range]').forEach(input => { input.max = String(maxLeverage); });
        queryAll('[data-leverage]').forEach(button => { button.hidden = number(button.dataset.leverage) > maxLeverage; });
        const marginModes = capabilities.marginModes || ['ISOLATED'];
        FuturesState.marginMode = marginModes.includes('ISOLATED') ? 'ISOLATED' : marginModes[0];
        setText('[data-margin-mode]', FuturesState.marginMode === 'ISOLATED' ? (text.isolated || 'Isolated') : (text.cross || 'Cross'));
        const fundingTab = query('[data-funding-tab]');
        if (fundingTab) fundingTab.hidden = !capabilities.fundingEnabled;
        const fundingValue = query('[data-market-funding]')?.closest('.futures-market-stat');
        const fundingTimer = query('[data-market-funding-countdown]')?.closest('.futures-market-stat');
        if (fundingValue) fundingValue.hidden = !capabilities.fundingEnabled;
        if (fundingTimer) fundingTimer.hidden = !capabilities.fundingEnabled;
        const advancedTypes = new Set(['STOP_MARKET', 'STOP_LIMIT', 'TAKE_PROFIT_MARKET', 'TAKE_PROFIT_LIMIT']);
        const advancedOrderTypes = query('[data-advanced-order-trigger]')?.closest('.futures-order-type-more');
        if (advancedOrderTypes) {
            advancedOrderTypes.hidden = !Array.from(advancedTypes).some(type => supportedTypes.has(type));
        }
    }

    function applyTradingPumpStatus(response) {
        if (typeof response !== 'string' || !response.startsWith('status\n')) return false;
        const previous = JSON.stringify({
            stable: FuturesState.stablePump,
            fast: FuturesState.fastPumps,
            active: FuturesState.activePumps
        });
        const values = response.split('\n');
        try {
            FuturesState.fastPumps = JSON.parse(values[1] || '[]');
        } catch (error) {
            FuturesState.fastPumps = [];
        }
        try {
            FuturesState.activePumps = JSON.parse(values[2] || '[]');
        } catch (error) {
            FuturesState.activePumps = [];
        }
        FuturesState.fastPumpsEndTime = number(values[3]) || -1;
        FuturesState.stablePump = number(values[4]);
        root.dataset.stablePump = String(FuturesState.stablePump);
        root.dataset.fastPumpsEndTime = String(FuturesState.fastPumpsEndTime);
        return previous !== JSON.stringify({
            stable: FuturesState.stablePump,
            fast: FuturesState.fastPumps,
            active: FuturesState.activePumps
        });
    }

    async function refreshMarket() {
        if (FuturesState.marketRequestInFlight) return;
        FuturesState.marketRequestInFlight = true;
        try {
            const [snapshot, pumpStatus] = await Promise.all([
                FuturesApi.market(FuturesState.selectedSymbol),
                FuturesApi.tradingStatus(FuturesState.selectedSymbol).catch(() => null)
            ]);
            const pumpStateChanged = applyTradingPumpStatus(pumpStatus);
            renderMarket(snapshot);
            if (pumpStateChanged && FuturesState.chartData.length) loadChartData();
            setConnection('connected');
        } catch (error) {
            const age = Date.now() - FuturesState.marketUpdatedAt;
            setConnection(age > 12000 ? 'stale' : 'reconnecting');
        } finally {
            FuturesState.marketRequestInFlight = false;
        }
    }

    async function fetchExternal(path) {
        const bases = [FuturesState.externalApiBase, 'https://api.binance.com/', 'https://api.binance.us'];
        let lastError;
        for (const base of Array.from(new Set(bases))) {
            const controller = new AbortController();
            const timeout = window.setTimeout(() => controller.abort(), 4500);
            try {
                const response = await fetch(base + path, {mode: 'cors', cache: 'no-store', signal: controller.signal});
                if (!response.ok) throw new Error('HTTP ' + response.status);
                const payload = await response.json();
                FuturesState.externalApiBase = base;
                return payload;
            } catch (error) {
                lastError = error;
            } finally {
                window.clearTimeout(timeout);
            }
        }
        throw lastError || new Error('Market provider unavailable');
    }

    function pumpParts(openTime, closeTime) {
        let before = 0;
        let inside = 0;
        const offset = FuturesState.serverOffsetSeconds;
        if (Array.isArray(FuturesState.fastPumps)) {
            FuturesState.fastPumps.forEach(pump => {
                const pumpTime = number(pump.time) + offset;
                const percent = number(pump.percent);
                if (pumpTime <= openTime) before += percent;
                else if (pumpTime <= closeTime) inside += percent;
            });
        }
        return [before, inside];
    }

    function transformKline(kline, latest) {
        const openTime = Math.floor(number(kline[0]) / 1000);
        const closeTime = Math.floor(number(kline[6]) / 1000);
        const stableScale = 1 + FuturesState.stablePump;
        const pumps = pumpParts(openTime, closeTime);
        let open = number(kline[1]) * stableScale * (1 + pumps[0]);
        let close = number(kline[4]) * stableScale * (1 + pumps[0] + pumps[1]);
        let high = number(kline[2]) * stableScale * (1 + pumps[0] + Math.max(0, pumps[1]));
        let low = number(kline[3]) * stableScale * (1 + pumps[0] + Math.min(0, pumps[1]));
        if (latest && FuturesState.markPrice > 0 && FuturesState.referenceIndexPrice > 0) {
            const liveScale = FuturesState.markPrice / FuturesState.referenceIndexPrice;
            const rawClose = number(kline[4]) || 1;
            const ratio = FuturesState.markPrice / rawClose;
            open = number(kline[1]) * ratio;
            close = FuturesState.markPrice;
            high = Math.max(open, close, number(kline[2]) * liveScale);
            low = Math.min(open, close, number(kline[3]) * liveScale);
        }
        return {
            timestamp: number(kline[0]),
            open: open,
            high: Math.max(high, open, close),
            low: Math.min(low, open, close),
            close: close,
            volume: number(kline[5]),
            turnover: number(kline[7])
        };
    }

    function intervalMilliseconds(interval) {
        const value = parseInt(interval, 10) || 1;
        if (interval.endsWith('m')) return value * 60000;
        if (interval.endsWith('h')) return value * 3600000;
        if (interval.endsWith('d')) return value * 86400000;
        if (interval.endsWith('w')) return value * 604800000;
        return 60000;
    }

    function fallbackChartData() {
        const price = FuturesState.markPrice || FuturesState.lastPrice;
        if (!price) return [];
        const duration = intervalMilliseconds(FuturesState.interval);
        const now = Date.now() + FuturesState.serverOffsetSeconds * 1000;
        const timestamp = Math.floor(now / duration) * duration;
        return [{timestamp, open: price, high: price, low: price, close: price, volume: 0, turnover: 0}];
    }

    function ensureChartHasMarketSnapshot() {
        const chart = FuturesState.chart;
        const stateNode = query('[data-chart-state]');
        if (!chart || !(FuturesState.markPrice > 0) || (FuturesState.chartData.length && stateNode?.hidden)) return;
        const fallback = fallbackChartData();
        if (!fallback.length) return;
        FuturesState.chartData = fallback;
        chart.setPriceVolumePrecision(pricePrecision(fallback[0].close), 4);
        chart.applyNewData(fallback, false);
        if (stateNode) stateNode.hidden = true;
        renderChartPriceLines();
    }

    function chartStyles(styleName) {
        const library = window.klinecharts;
        const candleType = library?.CandleType || {};
        const accent = cssValue('--green', '#42b074');
        const accentRgb = cssValue('--calm-accent-rgb', '66, 176, 116');
        const danger = cssValue('--futures-red', '#f1595a');
        const dangerRgb = cssValue('--calm-danger-rgb', '241, 89, 90');
        const muted = cssValue('--muteds', '#838a94');
        const gridLine = cssValue('--calm-line', '#1f2229');
        const axisLine = cssValue('--calm-line-strong', '#32363e');
        const types = {
            candle_solid: candleType.CandleSolid || 'candle_solid',
            candle_stroke: candleType.CandleStroke || 'candle_stroke',
            ohlc: candleType.Ohlc || 'ohlc',
            line: candleType.Area || 'area',
            area: candleType.Area || 'area'
        };
        return {
            grid: {
                show: true,
                horizontal: {show: true, color: gridLine, size: 1, style: 'solid', dashedValue: [2, 2]},
                vertical: {show: true, color: gridLine, size: 1, style: 'solid', dashedValue: [2, 2]}
            },
            candle: {
                type: types[styleName] || types.candle_solid,
                bar: {
                    upColor: accent, downColor: danger, noChangeColor: muted,
                    upBorderColor: accent, downBorderColor: danger, noChangeBorderColor: muted,
                    upWickColor: accent, downWickColor: danger, noChangeWickColor: muted
                },
                area: {
                    lineSize: 2,
                    lineColor: accent,
                    value: 'close',
                    backgroundColor: styleName === 'line'
                        ? [{offset: 0, color: 'rgba(' + accentRgb + ',0)'}, {offset: 1, color: 'rgba(' + accentRgb + ',0)'}]
                        : [{offset: 0, color: 'rgba(' + accentRgb + ',.2)'}, {offset: 1, color: 'rgba(' + accentRgb + ',.01)'}]
                },
                priceMark: {last: {show: true, line: {show: true, size: 1, style: 'dashed', dashedValue: [4, 3]}}}
            },
            indicator: {
                ohlc: {upColor: accent, downColor: danger, noChangeColor: muted},
                bars: [{upColor: 'rgba(' + accentRgb + ',.3)', downColor: 'rgba(' + dangerRgb + ',.3)', noChangeColor: 'rgba(123,132,144,.3)'}],
                lines: [{color: '#f2bd4b', size: 1}, {color: '#e15cb3', size: 1}, {color: '#9b8cff', size: 1}, {color: '#5e9bff', size: 1}]
            },
            xAxis: {axisLine: {show: true, color: axisLine, size: 1}, tickText: {show: true, color: muted, size: 12}},
            yAxis: {axisLine: {show: true, color: axisLine, size: 1}, tickText: {show: true, color: muted, size: 12}},
            crosshair: {
                show: true,
                horizontal: {show: true, line: {show: true, color: muted, size: 1, style: 'dashed', dashedValue: [4, 3]}, text: {show: true, color: '#ffffff', size: 12}},
                vertical: {show: true, line: {show: true, color: muted, size: 1, style: 'dashed', dashedValue: [4, 3]}, text: {show: true, color: '#ffffff', size: 12}}
            }
        };
    }

    function initChart() {
        const container = document.getElementById('futures-chart');
        const library = window.klinecharts;
        if (!container || !library?.init) {
            const state = query('[data-chart-state]');
            if (state) state.lastElementChild.textContent = text.requestFailed || 'Chart unavailable';
            return;
        }
        FuturesState.chart = library.init(container, {
            locale: document.documentElement.lang || 'en-US',
            thousandsSeparator: ',',
            styles: chartStyles(FuturesState.chartStyle)
        });
        if (!FuturesState.chart) return;
        FuturesState.chart.setOffsetRightDistance(12);
        FuturesState.chart.setBarSpace(8);
        toggleIndicator('MA', true, true);
        toggleIndicator('VOL', false, true);
        const resize = () => {
            try { FuturesState.chart?.resize(); } catch (error) { /* chart may be disposing */ }
            renderChartPriceLines();
        };
        if ('ResizeObserver' in window) new ResizeObserver(resize).observe(container);
        window.addEventListener('resize', resize, {passive: true});
        new MutationObserver(() => {
            FuturesState.chart?.setStyles(chartStyles(FuturesState.chartStyle));
            resize();
        }).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme', 'class']});
    }

    function pricePrecision(price) {
        if (price >= 1000) return 2;
        if (price >= 1) return 4;
        if (price >= .01) return 6;
        return 8;
    }

    async function loadChartData() {
        const chart = FuturesState.chart;
        if (!chart || FuturesState.chartLoadInFlight) return;
        FuturesState.chartLoadInFlight = true;
        const stateNode = query('[data-chart-state]');
        if (stateNode) stateNode.hidden = false;
        closeChartSocket();
        try {
            const raw = await fetchExternal('/api/v3/klines?symbol=' + encodeURIComponent(FuturesState.selectedSymbol) + '&interval=' + encodeURIComponent(FuturesState.interval) + '&limit=1000');
            if (!Array.isArray(raw)) throw new Error('Unexpected chart data');
            const serverNow = Date.now() + FuturesState.serverOffsetSeconds * 1000;
            const filtered = raw.filter(item => number(item?.[0]) <= serverNow + 1000);
            FuturesState.chartData = filtered.length
                ? filtered.map((item, index) => transformKline(item, index === filtered.length - 1))
                : fallbackChartData();
        } catch (error) {
            FuturesState.chartData = fallbackChartData();
        }
        if (FuturesState.chartData.length) {
            const latest = FuturesState.chartData[FuturesState.chartData.length - 1];
            chart.setPriceVolumePrecision(pricePrecision(latest.close), 4);
            chart.applyNewData(FuturesState.chartData, false);
            if (stateNode) stateNode.hidden = true;
            openChartSocket();
            renderChartPriceLines();
        } else if (stateNode) {
            stateNode.lastElementChild.textContent = text.noData || 'No data';
        }
        FuturesState.chartLoadInFlight = false;
    }

    function closeChartSocket() {
        if (FuturesState.chartSocket) {
            FuturesState.chartSocket.onclose = null;
            FuturesState.chartSocket.close();
            FuturesState.chartSocket = null;
        }
    }

    function openChartSocket() {
        if (!('WebSocket' in window)) return;
        const symbol = FuturesState.selectedSymbol.toLowerCase();
        const url = 'wss://stream.binance.com:9443/ws/' + symbol + '@kline_' + FuturesState.interval;
        try {
            const socket = new WebSocket(url);
            FuturesState.chartSocket = socket;
            socket.onmessage = event => {
                let payload;
                try { payload = JSON.parse(event.data); } catch (error) { return; }
                if (!payload?.k || socket !== FuturesState.chartSocket) return;
                const k = payload.k;
                const raw = [k.t, k.o, k.h, k.l, k.c, k.v, k.T, k.q];
                const candle = transformKline(raw, true);
                const last = FuturesState.chartData[FuturesState.chartData.length - 1];
                if (last?.timestamp === candle.timestamp) FuturesState.chartData[FuturesState.chartData.length - 1] = candle;
                else FuturesState.chartData.push(candle);
                FuturesState.chart?.updateData(candle);
                renderChartPriceLines();
            };
            socket.onerror = () => socket.close();
            socket.onclose = () => {
                if (socket === FuturesState.chartSocket) FuturesState.chartSocket = null;
            };
        } catch (error) {
            FuturesState.chartSocket = null;
        }
    }

    function setChartStyle(style) {
        FuturesState.chartStyle = style;
        storage.set('futures.chart.style', style);
        queryAll('[data-chart-style]').forEach(button => button.classList.toggle('is-active', button.dataset.chartStyle === style));
        const selected = query('[data-chart-style="' + style + '"]');
        setText('[data-style-label]', selected?.textContent?.trim() || style);
        FuturesState.chart?.setStyles(chartStyles(style));
        FuturesState.chart?.resize();
    }

    function setChartInterval(interval) {
        if (!interval || interval === FuturesState.interval) return;
        FuturesState.interval = interval;
        storage.set('futures.chart.interval', interval);
        queryAll('[data-chart-interval]').forEach(button => button.classList.toggle('is-active', button.dataset.chartInterval === interval));
        const selected = query('[data-chart-interval="' + interval + '"]');
        setText('[data-interval-label]', selected?.textContent?.trim() || interval);
        closePopovers();
        loadChartData();
    }

    function toggleIndicator(name, mainPane, forceAdd) {
        const chart = FuturesState.chart;
        if (!chart || !name) return;
        const current = FuturesState.chartIndicators.get(name);
        if (current && !forceAdd) {
            try { chart.removeIndicator(current.paneId, name); } catch (error) { /* library compatibility */ }
            FuturesState.chartIndicators.delete(name);
        } else if (!current) {
            try {
                const paneId = mainPane
                    ? chart.createIndicator({name: name, calcParams: name === 'MA' ? [7, 25, 99] : undefined}, true, {id: 'candle_pane'})
                    : chart.createIndicator(name, false, {id: 'futures-' + name.toLowerCase(), height: 92, minHeight: 60});
                if (paneId != null) FuturesState.chartIndicators.set(name, {paneId: paneId, mainPane: mainPane});
            } catch (error) {
                showToast(text.requestFailed || 'Indicator unavailable', 'error');
            }
        }
        queryAll('[data-chart-indicator]').forEach(button => button.classList.toggle('is-active', FuturesState.chartIndicators.has(button.dataset.chartIndicator)));
        chart.resize();
    }

    function renderChartPriceLines() {
        const layer = query('[data-chart-price-lines]');
        if (!layer || !FuturesState.chartData.length) return;
        const visible = FuturesState.chartData.slice(-120);
        let min = Math.min.apply(null, visible.map(item => number(item.low)));
        let max = Math.max.apply(null, visible.map(item => number(item.high)));
        const values = [FuturesState.markPrice, FuturesState.indexPrice].filter(value => value > 0);
        const position = FuturesState.positions.find(item => item.symbol === FuturesState.selectedSymbol && item.status === 'OPEN');
        if (position) values.push(number(position.entryPrice), number(position.liquidationPrice));
        if (!(max > min)) { min = Math.min.apply(null, values); max = Math.max.apply(null, values); }
        if (!(max > min)) return;
        const lines = [
            {kind: 'mark', label: text.labelMark || 'Mark', value: FuturesState.markPrice}
        ];
        const indexDifference = FuturesState.markPrice > 0
            ? Math.abs(FuturesState.indexPrice - FuturesState.markPrice) / FuturesState.markPrice
            : 1;
        if (indexDifference > .000001) {
            lines.push({kind: 'index', label: text.labelIndex || 'Index', value: FuturesState.indexPrice});
        }
        if (position) {
            lines.push({kind: 'entry', label: text.labelEntry || 'Entry', value: number(position.entryPrice)});
            lines.push({kind: 'liquidation', label: text.labelLiquidation || 'Liq.', value: number(position.liquidationPrice)});
        }
        FuturesState.openOrders.filter(order => order.symbol === FuturesState.selectedSymbol && order.reduceOnly && number(order.stopPrice) > 0).forEach(order => {
            lines.push({kind: order.type.startsWith('TAKE_PROFIT') ? 'entry' : 'liquidation', label: order.type.startsWith('TAKE_PROFIT') ? 'TP' : 'SL', value: number(order.stopPrice)});
        });
        layer.innerHTML = lines.filter(line => line.value > 0).map(line => {
            const top = clamp((max - line.value) / (max - min) * 100, 2, 98);
            return '<div class="futures-chart-price-line is-' + line.kind + '" style="top:' + top.toFixed(3) + '%"><span>' + escapeHtml(line.label + ' ' + formatPrice(line.value)) + '</span></div>';
        }).join('');
    }

    function closePopovers(except) {
        queryAll('[data-popover].is-open').forEach(popover => {
            if (popover !== except) popover.classList.remove('is-open');
        });
    }

    function defaultBookStep(price) {
        if (price >= 10000) return .1;
        if (price >= 100) return .01;
        if (price >= 1) return .001;
        return .00001;
    }

    function aggregateBook(rows, side) {
        const step = FuturesState.bookStep || defaultBookStep(FuturesState.markPrice || FuturesState.lastPrice);
        const buckets = new Map();
        rows.forEach(row => {
            const rawPrice = number(row[0]);
            const size = number(row[1]);
            if (!rawPrice || !size) return;
            const scaled = rawPrice * (FuturesState.referenceIndexPrice > 0 ? FuturesState.markPrice / FuturesState.referenceIndexPrice : 1);
            const bucketPrice = side === 'asks' ? Math.ceil(scaled / step) * step : Math.floor(scaled / step) * step;
            buckets.set(bucketPrice, (buckets.get(bucketPrice) || 0) + size);
        });
        const sorted = Array.from(buckets, entry => ({price: entry[0], size: entry[1]}))
            .sort((a, b) => side === 'asks' ? a.price - b.price : b.price - a.price)
            .slice(0, 16);
        let total = 0;
        sorted.forEach(row => { total += row.size; row.total = total; });
        return sorted;
    }

    function renderOrderBook() {
        const asksContainer = query('[data-book-asks]');
        const bidsContainer = query('[data-book-bids]');
        if (!asksContainer || !bidsContainer) return;
        const asks = FuturesState.orderBook.asks || [];
        const bids = FuturesState.orderBook.bids || [];
        const maxTotal = Math.max(1, ...asks.map(row => row.total), ...bids.map(row => row.total));
        const rowHtml = row => '<button type="button" class="futures-book-row" data-book-price="' + row.price + '" style="--depth:' + clamp(row.total / maxTotal * 100, 0, 100).toFixed(2) + '%"><span>' + formatPrice(row.price) + '</span><span>' + formatAmount(row.size, 5) + '</span><span>' + formatAmount(row.total, 4) + '</span></button>';
        asksContainer.innerHTML = (FuturesState.bookMode === 'bids' ? [] : asks.slice().reverse()).map(rowHtml).join('');
        bidsContainer.innerHTML = (FuturesState.bookMode === 'asks' ? [] : bids).map(rowHtml).join('');
        setText('[data-book-mid-price]', formatPrice(FuturesState.markPrice || FuturesState.lastPrice));
        const bestAsk = asks[0]?.price;
        const bestBid = bids[0]?.price;
        const spread = bestAsk && bestBid ? bestAsk - bestBid : 0;
        setText('[data-book-spread]', spread ? formatPrice(spread) + ' (' + (spread / bestBid * 100).toFixed(3) + '%)' : '--');
        const step = FuturesState.bookStep || defaultBookStep(FuturesState.markPrice || FuturesState.lastPrice);
        setText('[data-book-precision]', String(step));
    }

    function renderRecentTrades() {
        const container = query('[data-recent-trades]');
        if (!container) return;
        container.innerHTML = FuturesState.recentTrades.slice(0, 24).map(trade => {
            return '<div class="futures-trade-row ' + (trade.sell ? 'is-sell' : 'is-buy') + '"><span>' + formatPrice(trade.price) + '</span><span>' + formatAmount(trade.quantity, 5) + '</span><span>' + escapeHtml(formatTime(trade.time)) + '</span></div>';
        }).join('');
    }

    async function refreshPublicDepth() {
        try {
            const [depth, trades] = await Promise.all([
                fetchExternal('/api/v3/depth?symbol=' + encodeURIComponent(FuturesState.selectedSymbol) + '&limit=100'),
                fetchExternal('/api/v3/trades?symbol=' + encodeURIComponent(FuturesState.selectedSymbol) + '&limit=40')
            ]);
            FuturesState.orderBook = {
                asks: aggregateBook(Array.isArray(depth?.asks) ? depth.asks : [], 'asks'),
                bids: aggregateBook(Array.isArray(depth?.bids) ? depth.bids : [], 'bids')
            };
            const scale = FuturesState.referenceIndexPrice > 0 ? FuturesState.markPrice / FuturesState.referenceIndexPrice : 1;
            FuturesState.recentTrades = (Array.isArray(trades) ? trades : []).slice().reverse().map(item => ({
                price: number(item.price) * scale,
                quantity: number(item.qty),
                time: item.time,
                sell: Boolean(item.isBuyerMaker)
            }));
            renderOrderBook();
            renderRecentTrades();
        } catch (error) {
            // Keep the last valid public snapshot visible while reconnecting.
        }
    }

    function renderAccount() {
        const account = FuturesState.account;
        if (!account) return;
        setText('[data-account-wallet]', formatMoney(account.walletBalance));
        setText('[data-account-equity]', formatMoney(account.equity));
        setText('[data-account-available]', formatMoney(account.availableBalance));
        setText('[data-account-used]', formatMoney(number(account.usedPositionMargin) + number(account.reservedOrderMargin)));
        setText('[data-account-maintenance]', formatMoney(account.maintenanceMargin));
        setText('[data-account-unrealized]', formatMoney(account.unrealizedPnl));
        setText('[data-account-realized]', formatMoney(account.realizedPnl));
        setText('[data-account-margin-ratio]', formatPercent(account.marginRatio));
        setText('[data-order-available]', formatMoney(account.availableBalance));
        const bar = query('[data-account-margin-bar]');
        if (bar) {
            const ratio = clamp(number(account.marginRatio), 0, 100);
            bar.style.width = ratio + '%';
            bar.style.background = ratio >= 80 ? 'var(--futures-red)' : ratio >= 55 ? 'var(--futures-yellow)' : 'var(--green)';
        }
        updateOrderPreview();
    }

    function tableCell(value, label, className) {
        return '<span data-label="' + escapeHtml(label || '') + '"' + (className ? ' class="' + className + '"' : '') + '>' + value + '</span>';
    }

    function sideClass(value) { return value === 'LONG' || value === 'BUY' ? 'futures-positive' : 'futures-negative'; }
    function sideLabel(value) {
        if (value === 'LONG') return text.long || 'Long';
        if (value === 'SHORT') return text.short || 'Short';
        if (value === 'BUY') return text.buy || 'Buy';
        return text.sell || 'Sell';
    }

    function renderPositions() {
        const body = query('[data-positions-body]');
        const empty = query('[data-positions-empty]');
        if (!body) return;
        body.innerHTML = FuturesState.positions.map(position => {
            const pnl = number(position.unrealizedPnl);
            const symbol = '<strong>' + escapeHtml(position.symbol) + '</strong><small class="' + sideClass(position.positionSide) + '">' + escapeHtml(sideLabel(position.positionSide)) + ' / ' + escapeHtml(position.marginMode) + ' / ' + position.leverage + 'x</small>';
            const actions = '<span class="futures-row-actions" data-label="' + escapeHtml(text.actions || 'Actions') + '">' +
                '<button type="button" data-position-action-button="close" data-position-id="' + position.id + '">' + escapeHtml(text.close || 'Close') + '</button>' +
                '<button type="button" data-position-action-button="margin" data-position-id="' + position.id + '">' + escapeHtml(text.margin || 'Margin') + '</button>' +
                '<button type="button" data-position-action-button="tpsl" data-position-id="' + position.id + '">' + escapeHtml(text.tpsl || 'TP / SL') + '</button></span>';
            return '<div class="futures-data-row">' +
                tableCell(symbol, text.symbol || 'Symbol') +
                tableCell(formatAmount(position.quantity, 6) + ' ' + escapeHtml(FuturesState.baseAsset), text.size || 'Size') +
                tableCell(formatPrice(position.entryPrice), text.entryPrice || 'Entry Price') +
                tableCell(formatPrice(position.markPrice), text.markPrice || 'Mark Price') +
                tableCell(formatPrice(position.liquidationPrice), text.liquidationPrice || 'Liq. Price', 'futures-negative') +
                tableCell(formatMoney(position.isolatedMargin), text.margin || 'Margin') +
                tableCell(formatMoney(pnl) + ' / ' + formatPercent(position.roe), text.pnlRoe || 'PnL / ROE', pnl >= 0 ? 'futures-positive' : 'futures-negative') + actions + '</div>';
        }).join('');
        if (empty) empty.hidden = FuturesState.positions.length > 0;
        const closeAll = query('[data-close-all]');
        if (closeAll) closeAll.hidden = FuturesState.positions.length === 0;
        renderChartPriceLines();
    }

    function orderStatusLabel(status) {
        const values = {
            NEW: text.statusNew || 'New', PARTIALLY_FILLED: text.statusPartiallyFilled || 'Partially Filled',
            FILLED: text.statusFilled || 'Filled', CANCELED: text.statusCanceled || 'Canceled',
            REJECTED: text.statusRejected || 'Rejected', EXPIRED: text.statusExpired || 'Expired',
            COMPLETED: text.statusCompleted || 'Completed'
        };
        return values[status] || status || '--';
    }

    function renderOpenOrders() {
        const body = query('[data-orders-body]');
        const empty = query('[data-orders-empty]');
        if (!body) return;
        body.innerHTML = FuturesState.openOrders.map(order => {
            const action = '<span class="futures-row-actions" data-label="' + escapeHtml(text.actions || 'Actions') + '"><button type="button" class="is-danger" data-cancel-order="' + order.id + '">' + escapeHtml(text.cancel || 'Cancel') + '</button></span>';
            return '<div class="futures-data-row">' +
                tableCell(escapeHtml(order.symbol), text.symbol || 'Symbol') +
                tableCell(escapeHtml(sideLabel(order.side) + ' / ' + sideLabel(order.positionSide)), text.side || 'Side', sideClass(order.side)) +
                tableCell(escapeHtml(order.type), text.type || 'Type') +
                tableCell(order.price ? formatPrice(order.price) : (text.market || 'Market'), text.price || 'Price') +
                tableCell(order.stopPrice ? formatPrice(order.stopPrice) : '--', text.trigger || 'Trigger') +
                tableCell(formatAmount(order.quantity, 6), text.size || 'Size') +
                tableCell(formatAmount(order.filledQuantity, 6), text.filled || 'Filled') +
                tableCell(escapeHtml(formatTime(order.createdAt, true)), text.time || 'Time') + action + '</div>';
        }).join('');
        if (empty) empty.hidden = FuturesState.openOrders.length > 0;
        const cancelAll = query('[data-cancel-all]');
        if (cancelAll) cancelAll.hidden = FuturesState.openOrders.length === 0;
        renderChartPriceLines();
    }

    function renderOrderHistory() {
        const body = query('[data-order-history-body]');
        const empty = query('[data-order-history-empty]');
        if (!body) return;
        body.innerHTML = FuturesState.orderHistory.map(order => '<div class="futures-data-row">' +
            tableCell(escapeHtml(order.symbol), text.symbol || 'Symbol') +
            tableCell(escapeHtml(sideLabel(order.side)), text.side || 'Side', sideClass(order.side)) +
            tableCell(escapeHtml(order.type), text.type || 'Type') +
            tableCell(escapeHtml(orderStatusLabel(order.status)), text.status || 'Status') +
            tableCell(order.price ? formatPrice(order.price) : (text.market || 'Market'), text.price || 'Price') +
            tableCell(order.averagePrice ? formatPrice(order.averagePrice) : '--', text.average || 'Average') +
            tableCell(formatAmount(order.quantity, 6), text.size || 'Size') +
            tableCell(formatMoney(order.fee), text.fee || 'Fee') +
            tableCell(escapeHtml(formatTime(order.completedAt || order.createdAt, true)), text.time || 'Time') + '</div>').join('');
        if (empty) empty.hidden = FuturesState.orderHistory.length > 0;
    }

    function renderTradeHistory() {
        const body = query('[data-trade-history-body]');
        const empty = query('[data-trade-history-empty]');
        if (!body) return;
        body.innerHTML = FuturesState.tradeHistory.map(trade => {
            const pnl = number(trade.realizedPnl);
            return '<div class="futures-data-row">' +
                tableCell(escapeHtml(trade.symbol), text.symbol || 'Symbol') +
                tableCell(escapeHtml(sideLabel(trade.side)), text.side || 'Side', sideClass(trade.side)) +
                tableCell(formatPrice(trade.price), text.price || 'Price') +
                tableCell(formatAmount(trade.quantity, 6), text.size || 'Size') +
                tableCell(formatMoney(pnl), text.realizedPnl || 'Realized PnL', pnl >= 0 ? 'futures-positive' : 'futures-negative') +
                tableCell(formatMoney(trade.fee), text.fee || 'Fee') +
                tableCell(trade.maker ? (text.maker || 'Maker') : (text.taker || 'Taker'), text.liquidity || 'Liquidity') +
                tableCell(escapeHtml(formatTime(trade.createdAt, true)), text.time || 'Time') + '</div>';
        }).join('');
        if (empty) empty.hidden = FuturesState.tradeHistory.length > 0;
    }

    function renderTransfers() {
        const body = query('[data-transactions-body]');
        const empty = query('[data-transactions-empty]');
        if (!body) return;
        body.innerHTML = FuturesState.transfers.map(transfer => '<div class="futures-data-row">' +
            tableCell(escapeHtml(transfer.direction === 'SPOT_TO_FUTURES' ? (text.transferSpotToFutures || 'Spot to Futures') : (text.transferFuturesToSpot || 'Futures to Spot')), text.type || 'Type') +
            tableCell(formatMoney(transfer.amount) + ' USDT', text.amount || 'Amount') +
            tableCell(escapeHtml(orderStatusLabel(transfer.status)), text.status || 'Status') +
            tableCell(formatMoney(transfer.futuresBalanceAfter) + ' USDT', text.walletBalance || 'Futures Balance') +
            tableCell(escapeHtml(formatTime(transfer.createdAt, true)), text.time || 'Time') + '</div>').join('');
        if (empty) empty.hidden = FuturesState.transfers.length > 0;
    }

    function renderPrivateState() {
        renderAccount();
        renderPositions();
        renderOpenOrders();
        renderOrderHistory();
        renderTradeHistory();
        renderTransfers();
    }

    async function loadBootstrap() {
        if (!FuturesState.authorized) return;
        try {
            const payload = await FuturesApi.bootstrap(FuturesState.selectedSymbol);
            renderMarket(payload.market);
            applyCapabilities(payload.capabilities);
            FuturesState.account = payload.account;
            FuturesState.positions = payload.positions || [];
            FuturesState.openOrders = payload.openOrders || [];
            renderPrivateState();
        } catch (error) {
            handleError(error);
        }
    }

    async function refreshPrivateState(includeHistory) {
        if (!FuturesState.authorized || FuturesState.privateRequestInFlight) return;
        FuturesState.privateRequestInFlight = true;
        try {
            const requests = [FuturesApi.account(), FuturesApi.positions(), FuturesApi.orders(true, 100)];
            if (includeHistory) requests.push(FuturesApi.orders(false, 100), FuturesApi.trades(100), FuturesApi.transfers(100));
            const values = await Promise.all(requests);
            FuturesState.account = values[0];
            FuturesState.positions = values[1] || [];
            FuturesState.openOrders = values[2] || [];
            if (includeHistory) {
                FuturesState.orderHistory = values[3] || [];
                FuturesState.tradeHistory = values[4] || [];
                FuturesState.transfers = values[5] || [];
            }
            renderPrivateState();
        } catch (error) {
            if (error?.status === 401) {
                FuturesState.authorized = false;
                handleError(error);
            }
        } finally {
            FuturesState.privateRequestInFlight = false;
        }
    }

    function setOrderType(type) {
        if (!type) return;
        FuturesState.orderType = type;
        queryAll('[data-order-type]').forEach(button => button.classList.toggle('is-active', button.dataset.orderType === type));
        const advancedTypes = new Set(['STOP_MARKET', 'STOP_LIMIT', 'TAKE_PROFIT_MARKET', 'TAKE_PROFIT_LIMIT']);
        const advancedTrigger = query('[data-advanced-order-trigger]');
        const advancedLabel = query('[data-advanced-order-label]', advancedTrigger);
        if (advancedTrigger && advancedLabel) {
            if (!advancedLabel.dataset.defaultLabel) advancedLabel.dataset.defaultLabel = advancedLabel.textContent.trim();
            const selectedAdvanced = advancedTypes.has(type)
                ? query('[data-order-type="' + type + '"]', advancedTrigger.closest('.futures-order-type-more'))
                : null;
            advancedLabel.textContent = selectedAdvanced?.textContent?.trim() || advancedLabel.dataset.defaultLabel;
            advancedTrigger.classList.toggle('is-active', advancedTypes.has(type));
        }
        const requiresPrice = ['LIMIT', 'STOP_LIMIT', 'TAKE_PROFIT_LIMIT'].includes(type);
        const requiresTrigger = ['STOP_MARKET', 'STOP_LIMIT', 'TAKE_PROFIT_MARKET', 'TAKE_PROFIT_LIMIT'].includes(type);
        const priceField = query('[data-order-price-field]');
        const triggerField = query('[data-order-trigger-field]');
        const tif = query('[data-order-tif-wrap]');
        if (priceField) priceField.hidden = !requiresPrice;
        if (triggerField) triggerField.hidden = !requiresTrigger;
        if (tif) tif.hidden = !requiresPrice;
        const attached = query('[data-order-tpsl-toggle-wrap]');
        if (attached) attached.hidden = type !== 'MARKET';
        if (type !== 'MARKET') {
            const checkbox = query('[data-order-tpsl-toggle]');
            if (checkbox) checkbox.checked = false;
            const fields = query('[data-order-tpsl-fields]');
            if (fields) fields.hidden = true;
        }
        updateOrderPreview();
    }

    function referenceOrderPrice() {
        if (['LIMIT', 'STOP_LIMIT', 'TAKE_PROFIT_LIMIT'].includes(FuturesState.orderType)) {
            return number(query('[data-order-price]')?.value);
        }
        return FuturesState.markPrice || FuturesState.lastPrice;
    }

    function normalizedOrderQuantity() {
        const input = number(query('[data-order-quantity]')?.value);
        if (FuturesState.orderUnit === 'QUOTE') {
            const price = referenceOrderPrice();
            return price > 0 ? input / price : 0;
        }
        return input;
    }

    function estimatedLiquidation(side, entry, leverage) {
        if (!(entry > 0) || !(leverage > 0)) return 0;
        const maintenance = .005;
        return side === 'LONG'
            ? Math.max(0, entry * (1 - 1 / leverage + maintenance))
            : entry * (1 + 1 / leverage - maintenance);
    }

    function updateOrderPreview() {
        const quantity = normalizedOrderQuantity();
        const price = referenceOrderPrice();
        const notional = quantity * price;
        const margin = FuturesState.selectedLeverage > 0 ? notional / FuturesState.selectedLeverage : 0;
        const fee = notional * .0005;
        setText('[data-preview-notional]', formatMoney(notional));
        setText('[data-preview-margin]', formatMoney(margin));
        setText('[data-preview-fee]', formatMoney(fee));
        setText('[data-preview-liquidation]', formatPrice(estimatedLiquidation('LONG', price, FuturesState.selectedLeverage)));
    }

    function setOrderPercent(percent) {
        const available = number(FuturesState.account?.availableBalance);
        const price = referenceOrderPrice();
        const quoteSize = available * FuturesState.selectedLeverage * percent / 100;
        const value = FuturesState.orderUnit === 'QUOTE' ? quoteSize : (price > 0 ? quoteSize / price : 0);
        const input = query('[data-order-quantity]');
        const slider = query('[data-order-percent]');
        if (input) input.value = value > 0 ? String(Number(value.toPrecision(8))) : '';
        if (slider) slider.value = String(percent);
        queryAll('[data-percent]').forEach(button => button.classList.toggle('is-active', number(button.dataset.percent) === percent));
        updateOrderPreview();
    }

    function validateAttachedTpsl(positionSide, reference) {
        const enabled = Boolean(query('[data-order-tpsl-toggle]')?.checked);
        if (!enabled) return null;
        const takeProfit = number(query('[data-order-tp]')?.value);
        const stopLoss = number(query('[data-order-sl]')?.value);
        if (!takeProfit && !stopLoss) throw new Error(text.invalidAmount || 'Enter a TP or SL price');
        if (positionSide === 'LONG' && ((takeProfit && takeProfit <= reference) || (stopLoss && stopLoss >= reference))) {
            throw new Error(text.invalidTpsl || 'For Long, TP must be above and SL below the market price');
        }
        if (positionSide === 'SHORT' && ((takeProfit && takeProfit >= reference) || (stopLoss && stopLoss <= reference))) {
            throw new Error(text.invalidTpsl || 'For Short, TP must be below and SL above the market price');
        }
        return {takeProfit, stopLoss};
    }

    function buildOrder(positionSide) {
        const quantity = normalizedOrderQuantity();
        const price = number(query('[data-order-price]')?.value);
        const stopPrice = number(query('[data-order-trigger]')?.value);
        const requiresPrice = ['LIMIT', 'STOP_LIMIT', 'TAKE_PROFIT_LIMIT'].includes(FuturesState.orderType);
        const requiresTrigger = ['STOP_MARKET', 'STOP_LIMIT', 'TAKE_PROFIT_MARKET', 'TAKE_PROFIT_LIMIT'].includes(FuturesState.orderType);
        if (!(quantity > 0)) throw new Error(text.invalidAmount || 'Enter a valid amount');
        if (requiresPrice && !(price > 0)) throw new Error(text.invalidAmount || 'Enter a valid price');
        if (requiresTrigger && !(stopPrice > 0)) throw new Error(text.invalidAmount || 'Enter a valid trigger price');
        const executionPrice = requiresPrice ? price : FuturesState.markPrice;
        const requiredMargin = quantity * executionPrice / FuturesState.selectedLeverage;
        if (!query('[data-order-reduce-only]')?.checked && FuturesState.authorized && requiredMargin > number(FuturesState.account?.availableBalance) + .00000001) {
            throw new Error(text.insufficientMargin || 'Insufficient available margin');
        }
        const attached = validateAttachedTpsl(positionSide, executionPrice);
        return {
            payload: {
                symbol: FuturesState.selectedSymbol,
                side: positionSide === 'LONG' ? 'BUY' : 'SELL',
                positionSide: positionSide,
                type: FuturesState.orderType,
                quantity: quantity,
                price: requiresPrice ? price : null,
                stopPrice: requiresTrigger ? stopPrice : null,
                leverage: FuturesState.selectedLeverage,
                reduceOnly: Boolean(query('[data-order-reduce-only]')?.checked),
                marginMode: FuturesState.marginMode,
                timeInForce: FuturesState.timeInForce
            },
            attached: attached,
            preview: {
                notional: quantity * executionPrice,
                margin: requiredMargin,
                fee: quantity * executionPrice * .0005,
                liquidation: estimatedLiquidation(positionSide, executionPrice, FuturesState.selectedLeverage)
            }
        };
    }

    function fillOrderConfirmation(order) {
        const list = query('[data-confirm-list]');
        if (!list) return;
        const entries = [
            [text.symbol || 'Symbol', order.payload.symbol],
            [text.side || 'Side', sideLabel(order.payload.positionSide)],
            [text.type || 'Type', order.payload.type],
            [text.price || 'Price', order.payload.price ? formatPrice(order.payload.price) : (text.market || 'Market')],
            [text.size || 'Size', formatAmount(order.payload.quantity, 8) + ' ' + FuturesState.baseAsset],
            [text.leverage || 'Leverage', order.payload.leverage + 'x'],
            [text.marginMode || 'Margin Mode', order.payload.marginMode],
            [text.estimatedFee || 'Estimated Fee', formatMoney(order.preview.fee) + ' USDT'],
            [text.estimatedLiquidation || 'Est. Liquidation', formatPrice(order.preview.liquidation)]
        ];
        if (order.attached) entries.push(['TP / SL', (order.attached.takeProfit ? formatPrice(order.attached.takeProfit) : '--') + ' / ' + (order.attached.stopLoss ? formatPrice(order.attached.stopLoss) : '--')]);
        list.innerHTML = entries.map(entry => '<div><dt>' + escapeHtml(entry[0]) + '</dt><dd>' + escapeHtml(entry[1]) + '</dd></div>').join('');
    }

    async function createAttachedOrders(primary, attached) {
        if (!attached || primary.payload.type !== 'MARKET' || primary.payload.reduceOnly) return;
        const closingSide = primary.payload.positionSide === 'LONG' ? 'SELL' : 'BUY';
        const common = {
            symbol: primary.payload.symbol,
            side: closingSide,
            positionSide: primary.payload.positionSide,
            quantity: primary.payload.quantity,
            leverage: primary.payload.leverage,
            reduceOnly: true,
            marginMode: primary.payload.marginMode,
            timeInForce: 'GTC'
        };
        const tasks = [];
        if (attached.takeProfit) tasks.push(FuturesApi.placeOrder(Object.assign({}, common, {type: 'TAKE_PROFIT_MARKET', stopPrice: attached.takeProfit})));
        if (attached.stopLoss) tasks.push(FuturesApi.placeOrder(Object.assign({}, common, {type: 'STOP_MARKET', stopPrice: attached.stopLoss})));
        if (tasks.length) await Promise.all(tasks);
    }

    async function submitOrder(order, button) {
        setBusy(button, true);
        try {
            await FuturesApi.placeOrder(order.payload);
            await createAttachedOrders(order, order.attached);
            showToast(order.attached ? (text.tpslCreated || 'Order and TP/SL created') : (text.orderPlaced || 'Order placed'));
            query('[data-order-quantity]').value = '';
            setOrderPercent(0);
            await refreshPrivateState(true);
            closeModal(query('[data-modal="order-confirm"]'));
            closeMobileOrderPanel();
        } catch (error) {
            handleError(error);
        } finally {
            setBusy(button, false);
            FuturesState.pendingOrder = null;
        }
    }

    function prepareOrder(positionSide, button) {
        if (!requireAuthorization()) return;
        if (FuturesState.connectionStatus === 'stale' || FuturesState.connectionStatus === 'error') {
            showToast(text.stale || 'Market data is stale', 'error');
            return;
        }
        try {
            const order = buildOrder(positionSide);
            FuturesState.pendingOrder = order;
            const confirmation = query('[data-order-confirmation]');
            const shouldConfirm = confirmation ? confirmation.checked : storage.get('futures.order.confirmation', 'true') !== 'false';
            if (shouldConfirm) {
                fillOrderConfirmation(order);
                openModal('order-confirm');
            } else {
                submitOrder(order, button);
            }
        } catch (error) {
            showToast(error.message, 'error');
        }
    }

    function openPositionAction(position, action) {
        FuturesState.activePosition = position;
        setText('[data-position-modal-symbol]', position.symbol);
        queryAll('[data-position-action]').forEach(button => button.classList.toggle('is-active', button.dataset.positionAction === action));
        queryAll('[data-position-action-view]').forEach(view => view.classList.toggle('is-active', view.dataset.positionActionView === action));
        const quantity = query('[data-close-quantity]');
        if (quantity) quantity.value = position.quantity;
        const range = query('[data-close-percent]');
        if (range) range.value = '100';
        setText('[data-close-unit]', position.symbol.replace(/USDT$/i, '') || FuturesState.baseAsset);
        updateClosePreview();
        openModal('position');
    }

    function updateClosePreview() {
        const position = FuturesState.activePosition;
        if (!position) return;
        const quantity = Math.min(number(query('[data-close-quantity]')?.value), number(position.quantity));
        const delta = position.positionSide === 'LONG'
            ? number(position.markPrice) - number(position.entryPrice)
            : number(position.entryPrice) - number(position.markPrice);
        setText('[data-close-estimated-pnl]', formatMoney(quantity * delta) + ' USDT');
    }

    async function submitPositionClose(button) {
        const position = FuturesState.activePosition;
        if (!position) return;
        const quantity = Math.min(number(query('[data-close-quantity]')?.value), number(position.quantity));
        if (!(quantity > 0)) return showToast(text.invalidAmount || 'Enter a valid amount', 'error');
        const type = query('[data-close-order-type].is-active')?.dataset.closeOrderType || 'MARKET';
        setBusy(button, true);
        try {
            if (type === 'LIMIT') {
                const price = number(query('[data-close-price]')?.value);
                if (!(price > 0)) throw new Error(text.invalidAmount || 'Enter a valid price');
                await FuturesApi.placeOrder({
                    symbol: position.symbol,
                    side: position.positionSide === 'LONG' ? 'SELL' : 'BUY',
                    positionSide: position.positionSide,
                    type: 'LIMIT', quantity, price,
                    leverage: position.leverage, reduceOnly: true,
                    marginMode: position.marginMode, timeInForce: 'GTC'
                });
            } else {
                await FuturesApi.closePosition(position.id, quantity);
            }
            showToast(text.positionClosed || 'Position close submitted');
            closeModal();
            await refreshPrivateState(true);
        } catch (error) {
            handleError(error);
        } finally {
            setBusy(button, false);
        }
    }

    async function submitMargin(button) {
        const position = FuturesState.activePosition;
        const amount = number(query('[data-margin-amount]')?.value);
        const direction = query('[data-margin-action].is-active')?.dataset.marginAction || 'ADD';
        if (!position || !(amount > 0)) return showToast(text.invalidAmount || 'Enter a valid amount', 'error');
        setBusy(button, true);
        try {
            await FuturesApi.adjustMargin(position.id, direction, amount);
            showToast(text.marginUpdated || 'Margin updated');
            closeModal();
            await refreshPrivateState(true);
        } catch (error) {
            handleError(error);
        } finally { setBusy(button, false); }
    }

    async function submitPositionTpsl(button) {
        const position = FuturesState.activePosition;
        if (!position) return;
        const takeProfit = number(query('[data-tp-price]')?.value);
        const stopLoss = number(query('[data-sl-price]')?.value);
        try {
            const attached = {takeProfit, stopLoss};
            validateTpslForPosition(position, attached);
            setBusy(button, true);
            const side = position.positionSide === 'LONG' ? 'SELL' : 'BUY';
            const common = {
                symbol: position.symbol, side: side, positionSide: position.positionSide,
                quantity: position.quantity, leverage: position.leverage, reduceOnly: true,
                marginMode: position.marginMode, timeInForce: 'GTC'
            };
            const tasks = [];
            if (takeProfit) tasks.push(FuturesApi.placeOrder(Object.assign({}, common, {type: 'TAKE_PROFIT_MARKET', stopPrice: takeProfit})));
            if (stopLoss) tasks.push(FuturesApi.placeOrder(Object.assign({}, common, {type: 'STOP_MARKET', stopPrice: stopLoss})));
            await Promise.all(tasks);
            showToast(text.tpslCreated || 'TP/SL orders created');
            closeModal();
            await refreshPrivateState(true);
        } catch (error) {
            handleError(error);
        } finally { setBusy(button, false); }
    }

    function validateTpslForPosition(position, values) {
        const reference = number(position.markPrice);
        if (!values.takeProfit && !values.stopLoss) throw new Error(text.invalidAmount || 'Enter a TP or SL price');
        if (position.positionSide === 'LONG' && ((values.takeProfit && values.takeProfit <= reference) || (values.stopLoss && values.stopLoss >= reference))) {
            throw new Error(text.invalidTpsl || 'For Long, TP must be above and SL below Mark Price');
        }
        if (position.positionSide === 'SHORT' && ((values.takeProfit && values.takeProfit >= reference) || (values.stopLoss && values.stopLoss <= reference))) {
            throw new Error(text.invalidTpsl || 'For Short, TP must be below and SL above Mark Price');
        }
    }

    async function submitTransfer(button) {
        if (!requireAuthorization()) return;
        const amount = number(query('[data-transfer-amount]')?.value);
        const direction = query('[data-direction].is-active')?.dataset.direction || 'SPOT_TO_FUTURES';
        if (!(amount >= .01)) return showToast(text.invalidAmount || 'Enter a valid amount', 'error');
        setBusy(button, true);
        try {
            await FuturesApi.transfer(direction, amount);
            showToast(text.transferComplete || 'Transfer completed');
            query('[data-transfer-amount]').value = '';
            closeModal();
            await refreshPrivateState(true);
        } catch (error) {
            handleError(error);
        } finally { setBusy(button, false); }
    }

    let genericConfirmCallback = null;
    function askConfirmation(message, callback) {
        setText('[data-generic-confirm-text]', message);
        genericConfirmCallback = callback;
        openModal('confirm');
    }

    async function cancelOrder(id, button) {
        setBusy(button, true);
        try {
            await FuturesApi.cancelOrder(id);
            showToast(text.orderCanceled || 'Order canceled');
            await refreshPrivateState(true);
        } catch (error) { handleError(error); }
        finally { setBusy(button, false); }
    }

    function renderContracts() {
        const list = query('[data-contract-list]');
        if (!list) return;
        const term = (query('[data-contract-search]')?.value || '').trim().toUpperCase();
        const contracts = FuturesState.contracts.filter(contract => {
            const matchesSearch = !term || contract.symbol.includes(term) || contract.baseAsset.includes(term);
            const matchesScope = FuturesState.contractScope !== 'favorites' || FuturesState.favoriteSymbols.has(contract.symbol);
            return matchesSearch && matchesScope;
        });
        list.innerHTML = contracts.map(contract => {
            const favorite = FuturesState.favoriteSymbols.has(contract.symbol);
            return '<div class="futures-contract-row" data-contract-symbol="' + escapeHtml(contract.symbol) + '">' +
                '<button type="button" class="futures-contract-favorite ' + (favorite ? 'is-active' : '') + '" data-favorite-symbol="' + escapeHtml(contract.symbol) + '" aria-label="Favorite">' + (favorite ? '&#9733;' : '&#9734;') + '</button>' +
                '<button type="button" class="futures-contract-select" data-select-contract="' + escapeHtml(contract.symbol) + '">' +
                '<img src="' + escapeHtml(contract.icon || root.dataset.siteIcon || '') + '" alt=""><span><strong>' + escapeHtml(contract.symbol) + '</strong><small>' + escapeHtml(contract.baseAsset + ' / ' + contract.quoteAsset) + '</small></span>' +
                '<b>' + formatPrice(contract.lastPrice) + '</b><em class="' + (number(contract.changePercent24h) >= 0 ? 'futures-positive' : 'futures-negative') + '">' + formatPercent(contract.changePercent24h) + '</em></button></div>';
        }).join('');
        if (!contracts.length) list.innerHTML = '<div class="futures-empty-state">' + escapeHtml(text.noData || 'No data') + '</div>';
    }

    async function refreshContracts() {
        try {
            const contracts = await FuturesApi.contracts();
            FuturesState.contracts = Array.isArray(contracts) ? contracts : [];
            if (!query('[data-modal="contracts"]')?.hidden) renderContracts();
            if (!FuturesState.contracts.length) window.setTimeout(refreshContracts, 2500);
            return FuturesState.contracts.length > 0;
        } catch (error) {
            window.setTimeout(refreshContracts, 2500);
            return false;
        }
    }

    async function selectContract(symbol) {
        if (!symbol || symbol === FuturesState.selectedSymbol) { closeModal(); return; }
        closeChartSocket();
        FuturesState.selectedSymbol = symbol;
        const contract = FuturesState.contracts.find(item => item.symbol === symbol);
        if (contract) {
            FuturesState.baseAsset = contract.baseAsset;
            FuturesState.quoteAsset = contract.quoteAsset;
            const icon = query('.futures-contract-icon');
            if (icon && contract.icon) icon.src = contract.icon;
        }
        FuturesState.selectedLeverage = clamp(number(storage.get('futures.leverage.' + symbol, '10')), 1, number(FuturesState.capabilities.maxLeverage) || 50);
        syncLeverageControls();
        const url = new URL(window.location.href);
        url.searchParams.set('symbol', symbol);
        window.history.pushState({symbol: symbol}, '', url);
        setText('[data-market-symbol]', symbol);
        closeModal();
        setConnection('connecting');
        await refreshMarket();
        await Promise.all([loadChartData(), refreshPublicDepth()]);
        if (FuturesState.authorized) await loadBootstrap();
    }

    function syncLeverageControls() {
        const max = number(FuturesState.capabilities.maxLeverage) || 50;
        FuturesState.selectedLeverage = clamp(Math.round(FuturesState.selectedLeverage), 1, max);
        queryAll('[data-leverage-label]').forEach(node => { node.textContent = FuturesState.selectedLeverage + 'x'; });
        queryAll('[data-leverage-input], [data-leverage-range]').forEach(input => { input.value = String(FuturesState.selectedLeverage); });
        queryAll('[data-leverage]').forEach(button => button.classList.toggle('is-active', number(button.dataset.leverage) === FuturesState.selectedLeverage));
        updateOrderPreview();
    }

    function saveLeverage() {
        const input = query('[data-leverage-input]');
        FuturesState.selectedLeverage = clamp(number(input?.value) || 1, 1, number(FuturesState.capabilities.maxLeverage) || 50);
        storage.set('futures.leverage.' + FuturesState.selectedSymbol, FuturesState.selectedLeverage);
        syncLeverageControls();
        closeModal();
    }

    function updateCalculator() {
        const mode = query('[data-calculator-mode].is-active')?.dataset.calculatorMode || 'PNL';
        const entry = number(query('[data-calc-entry]')?.value);
        const exit = number(query('[data-calc-exit]')?.value);
        const size = number(query('[data-calc-size]')?.value);
        const leverage = Math.max(1, number(query('[data-calc-leverage]')?.value) || FuturesState.selectedLeverage);
        let result = '--';
        if (mode === 'PNL' && entry > 0 && exit > 0 && size > 0) {
            const pnl = (exit - entry) * size;
            const margin = entry * size / leverage;
            result = formatMoney(pnl) + ' USDT / ' + formatPercent(margin ? pnl / margin * 100 : 0);
        } else if (mode === 'TARGET' && entry > 0) {
            result = formatPrice(entry * (1 + .1 / leverage));
        } else if (mode === 'LIQUIDATION' && entry > 0) {
            result = formatPrice(estimatedLiquidation('LONG', entry, leverage));
        } else if (mode === 'MAX' && entry > 0) {
            result = formatAmount(number(FuturesState.account?.availableBalance) * leverage / entry, 8) + ' ' + FuturesState.baseAsset;
        }
        setText('[data-calculator-result]', result);
    }

    function setTerminalTab(name) {
        queryAll('[data-terminal-tab]').forEach(button => button.classList.toggle('is-active', button.dataset.terminalTab === name));
        queryAll('[data-terminal-view]').forEach(view => view.classList.toggle('is-active', view.dataset.terminalView === name));
        const cancelAll = query('[data-cancel-all]');
        const closeAll = query('[data-close-all]');
        if (cancelAll) cancelAll.hidden = name !== 'orders' || FuturesState.openOrders.length === 0;
        if (closeAll) closeAll.hidden = name !== 'positions' || FuturesState.positions.length === 0;
    }

    function setDepthTab(name) {
        queryAll('[data-depth-tab]').forEach(button => button.classList.toggle('is-active', button.dataset.depthTab === name));
        queryAll('[data-depth-view]').forEach(view => view.classList.toggle('is-active', view.dataset.depthView === name));
    }

    function setMobileMarketTab(name) {
        queryAll('[data-mobile-market-tab]').forEach(button => button.classList.toggle('is-active', button.dataset.mobileMarketTab === name));
        const chart = query('[data-mobile-market-panel="chart"]');
        const depth = query('[data-mobile-market-panel="book"]');
        if (chart) chart.classList.toggle('is-mobile-active', name === 'chart');
        if (depth) depth.classList.toggle('is-mobile-active', name === 'book' || name === 'trades');
        if (name === 'trades') setDepthTab('trades');
        if (name === 'book') setDepthTab('book');
        window.setTimeout(() => FuturesState.chart?.resize(), 40);
    }

    function openMobileOrderPanel(side) {
        const panel = query('[data-order-panel]');
        if (!panel) return;
        panel.dataset.mobileSide = side || '';
        panel.classList.add('is-mobile-open');
        document.body.classList.add('futures-scroll-locked');
        syncViewportHeight();
    }

    function closeMobileOrderPanel() {
        const panel = query('[data-order-panel]');
        if (panel) panel.classList.remove('is-mobile-open');
        if (!activeModal) document.body.classList.remove('futures-scroll-locked');
    }

    function bindEvents() {
        document.addEventListener('click', event => {
            const open = event.target.closest('[data-open-modal]');
            if (open) {
                const name = open.dataset.openModal;
                if (['transfer'].includes(name) && !requireAuthorization()) return;
                if (name === 'contracts') {
                    renderContracts();
                    if (!FuturesState.contracts.length) refreshContracts();
                }
                if (name === 'leverage') syncLeverageControls();
                if (name === 'calculator') updateCalculator();
                openModal(name);
                return;
            }
            const close = event.target.closest('[data-modal-close]');
            if (close) { closeModal(close.closest('[data-modal]')); return; }
            const popoverTrigger = event.target.closest('[data-popover-trigger]');
            if (popoverTrigger) {
                const popover = popoverTrigger.closest('[data-popover]');
                const shouldOpen = !popover.classList.contains('is-open');
                closePopovers(popover);
                popover.classList.toggle('is-open', shouldOpen);
                return;
            }
            if (!event.target.closest('[data-popover]')) closePopovers();

            const interval = event.target.closest('[data-chart-interval]');
            if (interval) return setChartInterval(interval.dataset.chartInterval);
            const style = event.target.closest('[data-chart-style]');
            if (style) { setChartStyle(style.dataset.chartStyle); closePopovers(); return; }
            const indicator = event.target.closest('[data-chart-indicator]');
            if (indicator) return toggleIndicator(indicator.dataset.chartIndicator, indicator.dataset.mainPane === 'true', false);
            const overlay = event.target.closest('[data-chart-overlay]');
            if (overlay) {
                try { FuturesState.chart?.createOverlay(overlay.dataset.chartOverlay); } catch (error) { handleError(error); }
                return;
            }
            const chartAction = event.target.closest('[data-chart-action]');
            if (chartAction) {
                const action = chartAction.dataset.chartAction;
                if (action === 'remove-overlays') FuturesState.chart?.removeOverlay();
                if (action === 'realtime') FuturesState.chart?.scrollToRealTime(250);
                if (action === 'fullscreen') {
                    const stage = query('[data-chart-stage]');
                    if (document.fullscreenElement) document.exitFullscreen();
                    else stage?.requestFullscreen?.();
                }
                return;
            }

            const depthTab = event.target.closest('[data-depth-tab]');
            if (depthTab) return setDepthTab(depthTab.dataset.depthTab);
            const mode = event.target.closest('[data-book-mode]');
            if (mode) {
                FuturesState.bookMode = mode.dataset.bookMode;
                queryAll('[data-book-mode]').forEach(button => button.classList.toggle('is-active', button === mode));
                renderOrderBook();
                return;
            }
            const precision = event.target.closest('[data-book-precision]');
            if (precision) {
                const base = defaultBookStep(FuturesState.markPrice || FuturesState.lastPrice);
                const choices = [base, base * 10, base * 100];
                const current = choices.findIndex(value => Math.abs(value - FuturesState.bookStep) < value / 1000);
                FuturesState.bookStep = choices[(current + 1) % choices.length];
                refreshPublicDepth();
                return;
            }
            const bookPrice = event.target.closest('[data-book-price]');
            if (bookPrice) {
                setOrderType('LIMIT');
                const price = query('[data-order-price]');
                if (price) price.value = bookPrice.dataset.bookPrice;
                updateOrderPreview();
                if (window.innerWidth <= 920) openMobileOrderPanel();
                return;
            }

            const orderType = event.target.closest('[data-order-type]');
            if (orderType) {
                setOrderType(orderType.dataset.orderType);
                closePopovers();
                return;
            }
            const unit = event.target.closest('[data-order-unit]');
            if (unit) {
                const input = query('[data-order-quantity]');
                const currentValue = number(input?.value);
                const price = referenceOrderPrice();
                if (FuturesState.orderUnit === 'BASE') {
                    FuturesState.orderUnit = 'QUOTE';
                    if (input && currentValue && price) input.value = String(Number((currentValue * price).toPrecision(8)));
                    unit.textContent = FuturesState.quoteAsset;
                } else {
                    FuturesState.orderUnit = 'BASE';
                    if (input && currentValue && price) input.value = String(Number((currentValue / price).toPrecision(8)));
                    unit.textContent = FuturesState.baseAsset;
                }
                updateOrderPreview();
                return;
            }
            const percent = event.target.closest('[data-percent]');
            if (percent) return setOrderPercent(number(percent.dataset.percent));
            const tif = event.target.closest('[data-tif]');
            if (tif) {
                FuturesState.timeInForce = tif.dataset.tif;
                queryAll('[data-tif]').forEach(button => button.classList.toggle('is-active', button === tif));
                return;
            }
            const submitSide = event.target.closest('[data-submit-side]');
            if (submitSide) return prepareOrder(submitSide.dataset.submitSide, submitSide);
            const confirmOrder = event.target.closest('[data-confirm-order]');
            if (confirmOrder && FuturesState.pendingOrder) return submitOrder(FuturesState.pendingOrder, confirmOrder);

            const terminalTab = event.target.closest('[data-terminal-tab]');
            if (terminalTab) return setTerminalTab(terminalTab.dataset.terminalTab);
            const positionAction = event.target.closest('[data-position-action-button]');
            if (positionAction) {
                const position = FuturesState.positions.find(item => String(item.id) === positionAction.dataset.positionId);
                if (position) openPositionAction(position, positionAction.dataset.positionActionButton);
                return;
            }
            const positionActionTab = event.target.closest('[data-position-action]');
            if (positionActionTab) {
                const action = positionActionTab.dataset.positionAction;
                queryAll('[data-position-action]').forEach(button => button.classList.toggle('is-active', button === positionActionTab));
                queryAll('[data-position-action-view]').forEach(view => view.classList.toggle('is-active', view.dataset.positionActionView === action));
                return;
            }
            const closeType = event.target.closest('[data-close-order-type]');
            if (closeType) {
                queryAll('[data-close-order-type]').forEach(button => button.classList.toggle('is-active', button === closeType));
                const priceField = query('[data-close-price-field]');
                if (priceField) priceField.hidden = closeType.dataset.closeOrderType !== 'LIMIT';
                return;
            }
            const closePreset = event.target.closest('[data-close-preset]');
            if (closePreset && FuturesState.activePosition) {
                const percentValue = number(closePreset.dataset.closePreset);
                query('[data-close-percent]').value = String(percentValue);
                query('[data-close-quantity]').value = String(number(FuturesState.activePosition.quantity) * percentValue / 100);
                updateClosePreview();
                return;
            }
            const marginAction = event.target.closest('[data-margin-action]');
            if (marginAction) {
                queryAll('[data-margin-action]').forEach(button => button.classList.toggle('is-active', button === marginAction));
                return;
            }
            if (event.target.closest('[data-submit-close]')) return submitPositionClose(event.target.closest('[data-submit-close]'));
            if (event.target.closest('[data-submit-margin]')) return submitMargin(event.target.closest('[data-submit-margin]'));
            if (event.target.closest('[data-submit-tpsl]')) return submitPositionTpsl(event.target.closest('[data-submit-tpsl]'));

            const cancel = event.target.closest('[data-cancel-order]');
            if (cancel) return askConfirmation(text.cancelOrderQuestion || 'Cancel this order?', () => cancelOrder(cancel.dataset.cancelOrder, cancel));
            if (event.target.closest('[data-cancel-all]')) {
                return askConfirmation(text.cancelAllQuestion || 'Cancel all open orders?', async () => {
                    await FuturesApi.cancelAll();
                    showToast(text.allCanceled || 'All orders canceled');
                    await refreshPrivateState(true);
                });
            }
            if (event.target.closest('[data-close-all]')) {
                return askConfirmation(text.closeAllQuestion || 'Close all positions at market?', async () => {
                    await Promise.all(FuturesState.positions.map(position => FuturesApi.closePosition(position.id, position.quantity)));
                    showToast(text.positionClosed || 'Positions close submitted');
                    await refreshPrivateState(true);
                });
            }
            const genericConfirm = event.target.closest('[data-generic-confirm]');
            if (genericConfirm && genericConfirmCallback) {
                const callback = genericConfirmCallback;
                genericConfirmCallback = null;
                setBusy(genericConfirm, true);
                Promise.resolve(callback()).catch(handleError).finally(() => {
                    setBusy(genericConfirm, false);
                    closeModal(query('[data-modal="confirm"]'));
                });
                return;
            }

            const direction = event.target.closest('[data-direction]');
            if (direction) {
                queryAll('[data-direction]').forEach(button => button.classList.toggle('is-active', button === direction));
                return;
            }
            if (event.target.closest('[data-submit-transfer]')) return submitTransfer(event.target.closest('[data-submit-transfer]'));

            const favorite = event.target.closest('[data-favorite-symbol]');
            if (favorite) {
                const symbol = favorite.dataset.favoriteSymbol;
                if (FuturesState.favoriteSymbols.has(symbol)) FuturesState.favoriteSymbols.delete(symbol);
                else FuturesState.favoriteSymbols.add(symbol);
                storage.set('futures.favoriteSymbols', Array.from(FuturesState.favoriteSymbols).join(','));
                renderContracts();
                return;
            }
            const contract = event.target.closest('[data-select-contract]');
            if (contract) return selectContract(contract.dataset.selectContract);
            const contractScope = event.target.closest('[data-contract-scope]');
            if (contractScope) {
                FuturesState.contractScope = contractScope.dataset.contractScope;
                queryAll('[data-contract-scope]').forEach(button => button.classList.toggle('is-active', button === contractScope));
                renderContracts();
                return;
            }

            const leverage = event.target.closest('[data-leverage]');
            if (leverage) {
                FuturesState.selectedLeverage = number(leverage.dataset.leverage);
                syncLeverageControls();
                return;
            }
            if (event.target.closest('[data-save-leverage]')) return saveLeverage();

            const calculatorMode = event.target.closest('[data-calculator-mode]');
            if (calculatorMode) {
                queryAll('[data-calculator-mode]').forEach(button => button.classList.toggle('is-active', button === calculatorMode));
                updateCalculator();
                return;
            }
            const mobileTab = event.target.closest('[data-mobile-market-tab]');
            if (mobileTab) return setMobileMarketTab(mobileTab.dataset.mobileMarketTab);
            const mobileOrder = event.target.closest('[data-mobile-order]');
            if (mobileOrder) return openMobileOrderPanel(mobileOrder.dataset.mobileOrder);
            if (event.target.closest('[data-mobile-order-close]')) return closeMobileOrderPanel();
            if (event.target.closest('[data-toggle-balances]')) {
                query('.futures-account-content')?.classList.toggle('is-private');
            }
        });

        document.addEventListener('input', event => {
            if (event.target.matches('[data-order-quantity], [data-order-price], [data-order-trigger], [data-order-tp], [data-order-sl]')) updateOrderPreview();
            if (event.target.matches('[data-order-percent]')) setOrderPercent(number(event.target.value));
            if (event.target.matches('[data-order-tpsl-toggle]')) query('[data-order-tpsl-fields]').hidden = !event.target.checked;
            if (event.target.matches('[data-order-confirmation]')) storage.set('futures.order.confirmation', String(event.target.checked));
            if (event.target.matches('[data-contract-search]')) renderContracts();
            if (event.target.matches('[data-leverage-input], [data-leverage-range]')) {
                FuturesState.selectedLeverage = clamp(number(event.target.value), 1, number(FuturesState.capabilities.maxLeverage) || 50);
                syncLeverageControls();
            }
            if (event.target.matches('[data-close-percent]') && FuturesState.activePosition) {
                query('[data-close-quantity]').value = String(number(FuturesState.activePosition.quantity) * number(event.target.value) / 100);
                updateClosePreview();
            }
            if (event.target.matches('[data-close-quantity], [data-close-price]')) updateClosePreview();
            if (event.target.matches('[data-calc-entry], [data-calc-exit], [data-calc-size], [data-calc-leverage]')) updateCalculator();
        });

        document.addEventListener('keydown', event => {
            if (event.key === 'Escape') {
                if (activeModal) closeModal();
                else { closePopovers(); closeMobileOrderPanel(); }
            }
        });
        document.addEventListener('fullscreenchange', () => FuturesState.chart?.resize());
        window.addEventListener('popstate', event => {
            const symbol = event.state?.symbol || new URL(window.location.href).searchParams.get('symbol');
            if (symbol) selectContract(symbol.toUpperCase());
        });
        window.visualViewport?.addEventListener('resize', syncViewportHeight, {passive: true});
    }

    function initializeUiState() {
        const intervalButton = query('[data-chart-interval="' + FuturesState.interval + '"]') || query('[data-chart-interval="1d"]');
        FuturesState.interval = intervalButton?.dataset.chartInterval || '1d';
        queryAll('[data-chart-interval]').forEach(button => button.classList.toggle('is-active', button === intervalButton));
        setText('[data-interval-label]', intervalButton?.textContent?.trim() || '1D');
        const validStyles = new Set(['candle_solid', 'candle_stroke', 'ohlc', 'line', 'area']);
        if (!validStyles.has(FuturesState.chartStyle)) FuturesState.chartStyle = 'candle_solid';
        queryAll('[data-chart-style]').forEach(button => button.classList.toggle('is-active', button.dataset.chartStyle === FuturesState.chartStyle));
        setText('[data-style-label]', query('[data-chart-style="' + FuturesState.chartStyle + '"]')?.textContent?.trim() || 'Candles');
        FuturesState.selectedLeverage = clamp(number(storage.get('futures.leverage.' + FuturesState.selectedSymbol, '10')), 1, 50);
        const confirmation = query('[data-order-confirmation]');
        if (confirmation) confirmation.checked = storage.get('futures.order.confirmation', 'true') !== 'false';
        FuturesState.bookStep = defaultBookStep(FuturesState.lastPrice);
        syncLeverageControls();
        setOrderType('MARKET');
        setMobileMarketTab('chart');
        setTerminalTab('positions');
        syncViewportHeight();
    }

    async function init() {
        bindEvents();
        initializeUiState();
        initChart();
        setConnection('connecting');
        const publicResults = await Promise.allSettled([
            FuturesApi.contracts(),
            FuturesApi.capabilities(),
            FuturesApi.market(FuturesState.selectedSymbol),
            FuturesApi.tradingStatus(FuturesState.selectedSymbol)
        ]);
        if (publicResults[0].status === 'fulfilled') {
            FuturesState.contracts = Array.isArray(publicResults[0].value) ? publicResults[0].value : [];
            if (!FuturesState.contracts.length) window.setTimeout(refreshContracts, 2500);
        } else {
            window.setTimeout(refreshContracts, 2000);
        }
        if (publicResults[1].status === 'fulfilled') applyCapabilities(publicResults[1].value);
        if (publicResults[3].status === 'fulfilled') applyTradingPumpStatus(publicResults[3].value);
        if (publicResults[2].status === 'fulfilled') {
            renderMarket(publicResults[2].value);
            setConnection('connected');
        } else {
            setConnection('reconnecting');
            refreshMarket();
        }
        await Promise.all([loadChartData(), refreshPublicDepth(), loadBootstrap()]);
        if (FuturesState.authorized) await refreshPrivateState(true);
        window.setInterval(refreshMarket, 2000);
        window.setInterval(refreshPublicDepth, 2500);
        if (FuturesState.authorized) {
            window.setInterval(() => refreshPrivateState(false), 3000);
            window.setInterval(() => refreshPrivateState(true), 12000);
        }
        window.setInterval(updateFundingCountdown, 1000);
        window.setInterval(() => {
            if (Date.now() - FuturesState.marketUpdatedAt > 10000) setConnection('stale');
        }, 2500);
    }

    init().catch(handleError);
})();
