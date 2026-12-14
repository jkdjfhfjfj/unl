(function () {
    'use strict';

    function clamp(value, min, max) {
        return Math.min(Math.max(value, min), max);
    }

    var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    var revealNodes = Array.prototype.slice.call(document.querySelectorAll('[data-vip-reveal]'));

    if (revealNodes.length) {
        if (!reduceMotion && 'IntersectionObserver' in window) {
            document.documentElement.classList.add('vip-motion-ready');
            var revealObserver = new IntersectionObserver(function (entries, observer) {
                entries.forEach(function (entry) {
                    if (!entry.isIntersecting) return;
                    entry.target.classList.add('is-vip-visible');
                    observer.unobserve(entry.target);
                });
            }, { rootMargin: '0px 0px -8% 0px', threshold: .12 });
            revealNodes.forEach(function (node) { revealObserver.observe(node); });
        } else {
            revealNodes.forEach(function (node) { node.classList.add('is-vip-visible'); });
        }
    }

    document.querySelectorAll('[data-vip-carousel]').forEach(function (carousel) {
        var viewport = carousel.querySelector('[data-vip-viewport]');
        var slides = Array.prototype.slice.call(carousel.querySelectorAll('[data-vip-slide]'));
        var dotsWrap = carousel.querySelector('[data-vip-dots]');
        if (!viewport || !slides.length || !dotsWrap) return;

        var active = Math.max(0, slides.findIndex(function (slide) { return slide.classList.contains('is-current'); }));
        var dots = slides.map(function (_, index) {
            var dot = document.createElement('button');
            dot.type = 'button';
            dot.setAttribute('aria-label', String(index + 1));
            dot.addEventListener('click', function () { goTo(index); });
            dotsWrap.appendChild(dot);
            return dot;
        });

        function setActive(index) {
            active = clamp(index, 0, slides.length - 1);
            slides.forEach(function (slide, slideIndex) {
                var isActive = slideIndex === active;
                slide.classList.toggle('is-active', isActive);
                slide.setAttribute('aria-current', isActive ? 'true' : 'false');
            });
            dots.forEach(function (dot, dotIndex) {
                dot.classList.toggle('is-active', dotIndex === active);
                dot.setAttribute('aria-current', dotIndex === active ? 'true' : 'false');
            });
        }

        function goTo(index) {
            setActive(index);
            viewport.scrollTo({ left: slides[active].offsetLeft - (viewport.clientWidth - slides[active].offsetWidth) / 2, behavior: reduceMotion ? 'auto' : 'smooth' });
        }

        var previous = carousel.querySelector('[data-vip-previous]');
        var next = carousel.querySelector('[data-vip-next]');
        if (previous) previous.addEventListener('click', function () { goTo((active - 1 + slides.length) % slides.length); });
        if (next) next.addEventListener('click', function () { goTo((active + 1) % slides.length); });
        viewport.addEventListener('keydown', function (event) {
            if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
            event.preventDefault();
            goTo(event.key === 'ArrowLeft' ? (active - 1 + slides.length) % slides.length : (active + 1) % slides.length);
        });

        var scrollTimer;
        viewport.addEventListener('scroll', function () {
            clearTimeout(scrollTimer);
            scrollTimer = window.setTimeout(function () {
                var viewportCenter = viewport.getBoundingClientRect().left + viewport.clientWidth / 2;
                var closest = 0;
                var distance = Infinity;
                slides.forEach(function (slide, index) {
                    var rect = slide.getBoundingClientRect();
                    var currentDistance = Math.abs(rect.left + rect.width / 2 - viewportCenter);
                    if (currentDistance < distance) { distance = currentDistance; closest = index; }
                });
                setActive(closest);
            }, 80);
        }, { passive: true });

        setActive(active);
        window.setTimeout(function () {
            viewport.scrollLeft = slides[active].offsetLeft - (viewport.clientWidth - slides[active].offsetWidth) / 2;
        }, 0);
    });

    var dialog = document.querySelector('[data-vip-dialog]');
    if (!dialog) return;

    var dom = {
        name: dialog.querySelector('[data-vip-dialog-name]'),
        price: dialog.querySelector('[data-vip-dialog-price]'),
        message: dialog.querySelector('[data-vip-dialog-message]'),
        announcer: dialog.querySelector('[data-vip-view-announcer]'),
        coinTrigger: dialog.querySelector('[data-vip-payment-coin-trigger]'),
        coinIcon: dialog.querySelector('[data-vip-payment-coin-icon]'),
        coinValue: dialog.querySelector('[data-vip-payment-coin-value]'),
        coinSubtitle: dialog.querySelector('[data-vip-payment-coin-subtitle]'),
        networkStep: dialog.querySelector('[data-vip-payment-network-step]'),
        networkTrigger: dialog.querySelector('[data-vip-payment-network-trigger]'),
        networkValue: dialog.querySelector('[data-vip-payment-network-value]'),
        networkSubtitle: dialog.querySelector('[data-vip-payment-network-subtitle]'),
        coinPicker: dialog.querySelector('[data-vip-payment-coin-picker]'),
        networkPicker: dialog.querySelector('[data-vip-payment-network-picker]'),
        coinSearch: dialog.querySelector('[data-vip-payment-coin-search]'),
        coinCurrent: dialog.querySelector('[data-vip-payment-coin-current]'),
        coinList: dialog.querySelector('[data-vip-payment-coin-list]'),
        networkAsset: dialog.querySelector('[data-vip-payment-network-asset]'),
        networkList: dialog.querySelector('[data-vip-payment-network-list]'),
        empty: dialog.querySelector('[data-vip-payment-empty]'),
        create: dialog.querySelector('[data-vip-create-payment]'),
        generatingTitle: dialog.querySelector('[data-vip-generating-title]'),
        qr: dialog.querySelector('[data-vip-payment-qr]'),
        timerWrap: dialog.querySelector('[data-vip-payment-timer-wrap]'),
        timer: dialog.querySelector('[data-vip-payment-timer]'),
        amount: dialog.querySelector('[data-vip-payment-amount]'),
        quote: dialog.querySelector('[data-vip-payment-quote]'),
        network: dialog.querySelector('[data-vip-payment-network]'),
        address: dialog.querySelector('[data-vip-payment-address]'),
        memoWrap: dialog.querySelector('[data-vip-payment-memo-wrap]'),
        memo: dialog.querySelector('[data-vip-payment-memo]'),
        memoWarning: dialog.querySelector('[data-vip-payment-memo-warning]'),
        received: dialog.querySelector('[data-vip-payment-received]'),
        required: dialog.querySelector('[data-vip-payment-required]'),
        receiptAsset: dialog.querySelector('[data-vip-payment-receipt-asset]'),
        confirmedWrap: dialog.querySelector('[data-vip-payment-confirmed-wrap]'),
        confirmed: dialog.querySelector('[data-vip-payment-confirmed]'),
        confirmedAsset: dialog.querySelector('[data-vip-payment-confirmed-asset]'),
        partial: dialog.querySelector('[data-vip-payment-partial]'),
        missing: dialog.querySelector('[data-vip-payment-missing]'),
        missingAsset: dialog.querySelector('[data-vip-payment-missing-asset]'),
        status: dialog.querySelector('[data-vip-payment-status]'),
        confirmations: dialog.querySelector('[data-vip-payment-confirmations]'),
        refresh: dialog.querySelector('[data-vip-refresh-payment]'),
        successLevel: dialog.querySelector('[data-vip-success-level]'),
        finish: dialog.querySelector('[data-vip-payment-finish]'),
        retry: dialog.querySelector('[data-vip-payment-retry]'),
        errorTitle: dialog.querySelector('[data-vip-error-title]'),
        errorText: dialog.querySelector('[data-vip-error-text]')
    };

    var views = {};
    dialog.querySelectorAll('[data-vip-payment-view]').forEach(function (view) {
        views[view.getAttribute('data-vip-payment-view')] = view;
    });
    var stepNodes = Array.prototype.slice.call(dialog.querySelectorAll('[data-vip-payment-step]'));
    var statusNodes = Array.prototype.slice.call(dialog.querySelectorAll('[data-vip-status-step]'));

    var state = {
        level: null,
        code: '',
        name: '',
        price: '',
        options: [],
        assets: [],
        selectedAsset: '',
        selectedOption: null,
        payment: null,
        copyValues: { amount: '', address: '', memo: '' },
        pollTimer: 0,
        countdownTimer: 0,
        requestController: null,
        requestGeneration: 0,
        polling: false,
        creating: false,
        completed: false,
        open: false,
        pickerOpen: '',
        pickerCloseTimers: { coin: 0, network: 0 },
        currentView: ''
    };

    function text(key, fallback) {
        return dialog.dataset[key] || fallback;
    }

    function setMessage(value, isError) {
        if (!dom.message) return;
        dom.message.textContent = value || '';
        dom.message.hidden = !value;
        dom.message.classList.toggle('is-error', Boolean(isError));
    }

    function setGeneratingTitle(value) {
        if (dom.generatingTitle) dom.generatingTitle.textContent = value;
    }

    function setSteps(activeStep) {
        var order = ['coins', 'payment', 'success'];
        var activeIndex = Math.max(0, order.indexOf(activeStep));
        stepNodes.forEach(function (node) {
            var index = order.indexOf(node.getAttribute('data-vip-payment-step'));
            node.classList.toggle('is-active', index === activeIndex);
            node.classList.toggle('is-complete', index < activeIndex || activeStep === 'success' && index === activeIndex);
        });
    }

    function showView(name, activeStep) {
        if (name !== 'coins') closePaymentPickers(false, true);
        var changed = state.currentView !== name;
        Object.keys(views).forEach(function (viewName) {
            var current = viewName === name;
            views[viewName].hidden = !current;
            views[viewName].classList.toggle('is-active', current);
        });
        state.currentView = name;
        setSteps(activeStep || (name === 'generating' ? 'coins' : name));
        dialog.setAttribute('data-payment-state', name);
        if (!changed || !views[name]) return;

        var headingTarget = views[name].querySelector('[data-vip-view-focus]');
        var focusTarget = name === 'payment'
            ? views[name].querySelector('[data-vip-copy="amount"]') || headingTarget
            : headingTarget;
        var announcement = headingTarget ? headingTarget.textContent.trim() : '';
        if (dom.announcer && announcement) {
            dom.announcer.textContent = '';
            window.setTimeout(function () {
                if (state.currentView === name) dom.announcer.textContent = announcement;
            }, 0);
        }
        if (state.open && focusTarget) {
            window.requestAnimationFrame(function () {
                if (!state.open || state.currentView !== name || views[name].hidden) return;
                try { focusTarget.focus({ preventScroll: true }); }
                catch (ignore) { focusTarget.focus(); }
            });
        }
    }

    function stopTimers() {
        window.clearTimeout(state.pollTimer);
        window.clearTimeout(state.countdownTimer);
        state.pollTimer = 0;
        state.countdownTimer = 0;
    }

    function abortRequest() {
        if (state.requestController) state.requestController.abort();
        state.requestController = null;
        state.polling = false;
    }

    function stopActivity(invalidate) {
        stopTimers();
        abortRequest();
        if (invalidate) state.requestGeneration += 1;
    }

    function newRequestController() {
        abortRequest();
        state.requestController = typeof AbortController === 'function' ? new AbortController() : null;
        return state.requestController;
    }

    function isAbort(error) {
        return error && error.name === 'AbortError';
    }

    async function fetchJson(url, options) {
        var response = await fetch(url, options);
        var raw = await response.text();
        var payload = {};
        if (raw) {
            try { payload = JSON.parse(raw); }
            catch (ignore) { payload = { code: raw.trim() }; }
        }
        if (!response.ok) {
            var error = new Error('Request failed');
            error.status = response.status;
            error.payload = payload;
            throw error;
        }
        if (payload && payload.success === false) {
            var applicationError = new Error('Request rejected');
            applicationError.status = response.status;
            applicationError.payload = payload;
            throw applicationError;
        }
        return payload || {};
    }

    function errorCode(error) {
        var payload = error && error.payload;
        if (typeof payload === 'string') return payload.toLowerCase();
        return String(payload && (payload.code || payload.status || payload.error) || '').toLowerCase();
    }

    function errorMessage(error, fallbackKey) {
        var code = errorCode(error);
        if (code.indexOf('expired') !== -1) return text('paymentExpired', 'This payment has expired.');
        if (code.indexOf('failed') !== -1 || code.indexOf('cancel') !== -1) return text('paymentFailed', 'The payment could not be completed.');
        if (['purchase_disabled', 'invalid_level', 'already_owned', 'price_not_configured', 'domain_not_found', 'not_supported', 'invalid_prices', 'payment_unavailable'].indexOf(code) !== -1) {
            return text('paymentUnavailable', 'This VIP upgrade is currently unavailable.');
        }
        return text(fallbackKey, 'Unable to complete the request. Please try again.');
    }

    function priceText(price) {
        if (price == null) return '';
        if (typeof price === 'string' || typeof price === 'number') return String(price);
        var amount = price.amount != null ? price.amount : (price.value != null ? price.value : price.upgradeAmount);
        var currency = price.currency || price.asset || 'USDT';
        return amount == null ? '' : String(amount) + ' ' + currency;
    }

    function decimalParts(value) {
        var match = String(value == null ? '' : value).trim().replace(/^\+/, '').match(/^(\d+)(?:\.(\d+))?$/);
        if (!match) return null;
        return {
            whole: match[1].replace(/^0+(?=\d)/, '') || '0',
            fraction: match[2] || ''
        };
    }

    function alignedDecimals(left, right) {
        var a = decimalParts(left);
        var b = decimalParts(right);
        if (!a || !b) return null;
        var scale = Math.max(a.fraction.length, b.fraction.length);
        var aDigits = (a.whole + a.fraction.padEnd(scale, '0')).replace(/^0+(?=\d)/, '') || '0';
        var bDigits = (b.whole + b.fraction.padEnd(scale, '0')).replace(/^0+(?=\d)/, '') || '0';
        var width = Math.max(aDigits.length, bDigits.length);
        return { a: aDigits.padStart(width, '0'), b: bDigits.padStart(width, '0'), scale: scale };
    }

    function compareDecimal(left, right) {
        var aligned = alignedDecimals(left, right);
        if (!aligned) return null;
        if (aligned.a === aligned.b) return 0;
        return aligned.a > aligned.b ? 1 : -1;
    }

    function subtractDecimal(left, right) {
        var aligned = alignedDecimals(left, right);
        if (!aligned || aligned.a <= aligned.b) return aligned ? '0' : '';
        var result = '';
        var borrow = 0;
        for (var index = aligned.a.length - 1; index >= 0; index -= 1) {
            var digit = Number(aligned.a.charAt(index)) - borrow - Number(aligned.b.charAt(index));
            if (digit < 0) { digit += 10; borrow = 1; }
            else borrow = 0;
            result = String(digit) + result;
        }
        result = result.replace(/^0+(?=\d)/, '') || '0';
        if (aligned.scale > 0) {
            result = result.padStart(aligned.scale + 1, '0');
            result = result.slice(0, -aligned.scale) + '.' + result.slice(-aligned.scale);
            result = result.replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
        }
        return result;
    }

    function updateServerSummary(payload) {
        var target = payload && payload.target;
        var targetName = payload && (payload.levelName || (target && (target.name || target.displayName)));
        if (targetName) {
            state.name = String(targetName);
            if (dom.name) dom.name.textContent = state.name;
        }
        var formattedPrice = priceText(payload && (payload.price || payload.upgradePrice || (payload.upgradeCostUsd != null ? { amount: payload.upgradeCostUsd, currency: 'USDT' } : null)));
        if (formattedPrice) {
            state.price = formattedPrice;
            if (dom.price) dom.price.textContent = formattedPrice;
        }
    }

    function normalizeOption(raw, index) {
        raw = raw || {};
        var asset = String(raw.asset || raw.coin || raw.symbol || '').toUpperCase();
        var network = String(raw.network || raw.chain || '');
        var paymentOption = String(raw.paymentOption || raw.id || raw.code || [asset, network].filter(Boolean).join('_') || index);
        var id = String(raw.id || paymentOption);
        return {
            id: id,
            paymentOption: paymentOption,
            asset: asset || id,
            name: String(raw.name || raw.title || raw.assetName || asset || id),
            network: network,
            iconUrl: String(raw.iconUrl || raw.icon || ''),
            requiredAmount: String(raw.requiredAmount != null ? raw.requiredAmount : ''),
            disabled: raw.available === false || raw.disabled === true
        };
    }

    function normalizeOptions(payload) {
        var source = payload && (payload.options || payload.paymentOptions || payload.coins);
        if (!Array.isArray(source)) return [];
        var seen = Object.create(null);
        return source.map(normalizeOption).filter(function (option) {
            if (!option.paymentOption || seen[option.paymentOption]) return false;
            seen[option.paymentOption] = true;
            return true;
        });
    }

    function groupPaymentAssets(options) {
        var groups = [];
        var byAsset = Object.create(null);
        options.forEach(function (option) {
            var key = option.asset.toUpperCase();
            var group = byAsset[key];
            if (!group) {
                group = {
                    asset: key,
                    name: option.name,
                    iconUrl: option.iconUrl,
                    options: [],
                    disabled: true
                };
                byAsset[key] = group;
                groups.push(group);
            }
            if (!group.iconUrl && option.iconUrl) group.iconUrl = option.iconUrl;
            if ((!group.name || group.name === group.asset) && option.name) group.name = option.name;
            group.options.push(option);
            if (!option.disabled) group.disabled = false;
        });
        return groups;
    }

    function networkTitle(value) {
        var network = String(value || '').toUpperCase();
        var names = {
            ERC20: 'Ethereum',
            BEP20: 'BNB Smart Chain',
            TRC20: 'TRON',
            BTC: 'Bitcoin',
            LTC: 'Litecoin',
            SOL: 'Solana',
            TON: 'TON',
            BASE: 'Base',
            XRP: 'XRP Ledger'
        };
        return names[network] || network;
    }

    function currentAsset() {
        return state.assets.find(function (asset) { return asset.asset === state.selectedAsset; }) || null;
    }

    function appendPaymentIcon(container, item) {
        if (!container) return;
        container.replaceChildren();
        if (item && item.iconUrl) {
            var image = document.createElement('img');
            image.src = item.iconUrl;
            image.alt = '';
            image.addEventListener('error', function () {
                image.remove();
                container.textContent = item.asset.slice(0, 1);
            }, { once: true });
            container.appendChild(image);
        } else {
            container.textContent = item ? item.asset.slice(0, 1) : '?';
        }
    }

    function renderSelectionControls() {
        var asset = currentAsset();
        appendPaymentIcon(dom.coinIcon, asset);
        if (dom.coinValue) {
            dom.coinValue.textContent = asset
                ? asset.asset
                : (dom.coinTrigger && dom.coinTrigger.dataset.placeholder || 'Choose coin');
        }
        if (dom.coinSubtitle) {
            dom.coinSubtitle.textContent = asset
                ? asset.name
                : (dom.coinTrigger && dom.coinTrigger.dataset.hint || 'Select the payment asset');
        }
        if (dom.coinTrigger) {
            dom.coinTrigger.disabled = !state.assets.some(function (item) { return !item.disabled; });
            dom.coinTrigger.classList.toggle('is-selected', Boolean(asset));
            dom.coinTrigger.classList.toggle('is-empty', !asset);
        }

        var networkReady = Boolean(asset && asset.options.some(function (option) { return !option.disabled; }));
        if (dom.networkStep) {
            dom.networkStep.classList.toggle('is-disabled', !networkReady);
            dom.networkStep.setAttribute('aria-disabled', networkReady ? 'false' : 'true');
        }
        if (dom.networkTrigger) {
            dom.networkTrigger.disabled = !networkReady;
            dom.networkTrigger.setAttribute('aria-disabled', networkReady ? 'false' : 'true');
            dom.networkTrigger.classList.toggle('is-selected', Boolean(state.selectedOption));
            dom.networkTrigger.classList.toggle('is-empty', !state.selectedOption);
        }
        if (dom.networkValue) {
            dom.networkValue.textContent = state.selectedOption
                ? networkTitle(state.selectedOption.network || state.selectedOption.asset)
                : (dom.networkTrigger && dom.networkTrigger.dataset.placeholder || 'Choose network');
        }
        if (dom.networkSubtitle) {
            dom.networkSubtitle.textContent = state.selectedOption
                ? state.selectedOption.asset + ' / ' + (state.selectedOption.network || state.selectedOption.asset)
                : (dom.networkTrigger && (networkReady ? dom.networkTrigger.dataset.ready : dom.networkTrigger.dataset.awaiting)
                    || (networkReady ? 'Choose a network for this coin' : 'Select a coin first'));
        }
        if (dom.create) dom.create.disabled = !state.selectedOption || state.selectedOption.disabled;
    }

    function makePickerState(selected) {
        var stateNode = document.createElement('span');
        stateNode.className = 'vip-payment-picker__option-state';
        stateNode.setAttribute('aria-hidden', 'true');
        var dot = document.createElement('span');
        stateNode.appendChild(dot);
        if (selected) stateNode.classList.add('is-selected');
        return stateNode;
    }

    function renderCoinOptions(query) {
        if (!dom.coinList) return;
        dom.coinList.replaceChildren();
        var normalized = String(query || '').trim().toLowerCase();
        var assets = state.assets.filter(function (asset) {
            return !normalized || asset.asset.toLowerCase().indexOf(normalized) !== -1
                || asset.name.toLowerCase().indexOf(normalized) !== -1;
        });

        if (dom.coinCurrent) {
            dom.coinCurrent.replaceChildren();
            var selected = currentAsset();
            if (selected) {
                var chip = document.createElement('span');
                chip.className = 'vip-payment-picker__current-chip';
                chip.textContent = (dom.coinPicker && dom.coinPicker.dataset.selectedLabel || 'Selected') + ': ' + selected.asset;
                dom.coinCurrent.appendChild(chip);
            }
        }

        if (!assets.length) {
            var empty = document.createElement('div');
            empty.className = 'vip-payment-picker__empty';
            empty.textContent = dom.coinPicker && dom.coinPicker.dataset.empty || 'No matching coins';
            dom.coinList.appendChild(empty);
            return;
        }

        assets.forEach(function (asset, index) {
            var selected = asset.asset === state.selectedAsset;
            var item = document.createElement('button');
            item.type = 'button';
            item.id = 'vip-payment-coin-' + index;
            item.className = 'vip-payment-picker__option' + (selected ? ' is-selected' : '') + (asset.disabled ? ' is-disabled' : '');
            item.setAttribute('role', 'option');
            item.setAttribute('aria-selected', selected ? 'true' : 'false');
            if (asset.disabled) {
                item.disabled = true;
                item.setAttribute('aria-disabled', 'true');
            }
            item.dataset.vipPaymentCoin = asset.asset;

            var icon = document.createElement('span');
            icon.className = 'vip-payment-picker__option-icon';
            appendPaymentIcon(icon, asset);
            var copy = document.createElement('span');
            copy.className = 'vip-payment-picker__option-copy';
            var symbol = document.createElement('strong');
            symbol.textContent = asset.asset;
            var name = document.createElement('small');
            name.textContent = asset.name;
            copy.append(symbol, name);
            var meta = document.createElement('span');
            meta.className = 'vip-payment-picker__option-meta';
            meta.textContent = asset.options.length === 1 ? networkTitle(asset.options[0].network) : '';
            item.append(icon, copy, meta, makePickerState(selected));
            dom.coinList.appendChild(item);
        });
    }

    function renderNetworkAsset() {
        if (!dom.networkAsset) return;
        dom.networkAsset.replaceChildren();
        var asset = currentAsset();
        if (!asset) return;
        var icon = document.createElement('span');
        icon.className = 'vip-payment-picker__option-icon';
        appendPaymentIcon(icon, asset);
        var copy = document.createElement('span');
        copy.className = 'vip-payment-picker__option-copy';
        var symbol = document.createElement('strong');
        symbol.textContent = asset.asset;
        var name = document.createElement('small');
        name.textContent = asset.name;
        copy.append(symbol, name);
        dom.networkAsset.append(icon, copy);
    }

    function renderNetworkOptions() {
        if (!dom.networkList) return;
        dom.networkList.replaceChildren();
        renderNetworkAsset();
        var asset = currentAsset();
        if (!asset) return;
        asset.options.forEach(function (option, index) {
            var selected = Boolean(state.selectedOption)
                && option.paymentOption === state.selectedOption.paymentOption;
            var item = document.createElement('button');
            item.type = 'button';
            item.id = 'vip-payment-network-' + index;
            item.className = 'vip-payment-picker__option vip-payment-picker__option--network'
                + (selected ? ' is-selected' : '') + (option.disabled ? ' is-disabled' : '');
            item.setAttribute('role', 'option');
            item.setAttribute('aria-selected', selected ? 'true' : 'false');
            if (option.disabled) {
                item.disabled = true;
                item.setAttribute('aria-disabled', 'true');
            }
            item.dataset.vipPaymentOption = option.paymentOption;

            var copy = document.createElement('span');
            copy.className = 'vip-payment-picker__option-copy';
            var network = document.createElement('strong');
            network.textContent = networkTitle(option.network || option.asset);
            var description = document.createElement('small');
            description.textContent = option.network || option.asset;
            copy.append(network, description);
            var meta = document.createElement('span');
            meta.className = 'vip-payment-picker__option-meta';
            meta.textContent = option.requiredAmount ? option.requiredAmount + ' ' + option.asset : '';
            item.append(copy, meta, makePickerState(selected));
            dom.networkList.appendChild(item);
        });
    }

    function pickerParts(kind) {
        return kind === 'network'
            ? { picker: dom.networkPicker, trigger: dom.networkTrigger, list: dom.networkList }
            : { picker: dom.coinPicker, trigger: dom.coinTrigger, list: dom.coinList };
    }

    function closePaymentPicker(kind, focusTrigger, immediate) {
        var parts = pickerParts(kind);
        if (!parts.picker) return;
        window.clearTimeout(state.pickerCloseTimers[kind]);
        state.pickerCloseTimers[kind] = 0;
        if (parts.trigger) parts.trigger.setAttribute('aria-expanded', 'false');
        if (state.pickerOpen === kind) state.pickerOpen = '';
        if (immediate || parts.picker.hidden) {
            parts.picker.hidden = true;
            parts.picker.classList.remove('is-closing');
            if (focusTrigger && parts.trigger && state.open) parts.trigger.focus({ preventScroll: true });
            return;
        }
        parts.picker.classList.add('is-closing');
        state.pickerCloseTimers[kind] = window.setTimeout(function () {
            parts.picker.hidden = true;
            parts.picker.classList.remove('is-closing');
            state.pickerCloseTimers[kind] = 0;
            if (focusTrigger && parts.trigger && state.open) parts.trigger.focus({ preventScroll: true });
        }, 190);
    }

    function closePaymentPickers(focusTrigger, immediate) {
        var openKind = state.pickerOpen;
        closePaymentPicker('coin', focusTrigger && openKind === 'coin', immediate);
        closePaymentPicker('network', focusTrigger && openKind === 'network', immediate);
    }

    function openPaymentPicker(kind) {
        var parts = pickerParts(kind);
        if (!parts.picker || !parts.trigger || parts.trigger.disabled) return;
        var other = kind === 'coin' ? 'network' : 'coin';
        closePaymentPicker(other, false, true);
        window.clearTimeout(state.pickerCloseTimers[kind]);
        state.pickerCloseTimers[kind] = 0;
        state.pickerOpen = kind;
        parts.picker.hidden = false;
        parts.picker.classList.remove('is-closing');
        parts.trigger.setAttribute('aria-expanded', 'true');
        if (kind === 'coin') {
            if (dom.coinSearch) dom.coinSearch.value = '';
            renderCoinOptions('');
        } else {
            renderNetworkOptions();
        }
        window.requestAnimationFrame(function () {
            if (!state.open || state.pickerOpen !== kind) return;
            if (kind === 'coin' && dom.coinSearch) {
                dom.coinSearch.focus({ preventScroll: true });
                return;
            }
            var selected = parts.list && parts.list.querySelector('.is-selected:not(:disabled)');
            var first = parts.list && parts.list.querySelector('.vip-payment-picker__option:not(:disabled)');
            if (selected || first) (selected || first).focus({ preventScroll: true });
        });
    }

    function selectCoin(assetSymbol) {
        var asset = state.assets.find(function (item) { return item.asset === assetSymbol; });
        if (!asset || asset.disabled) return;
        if (state.selectedAsset === asset.asset) {
            closePaymentPicker('coin', true, false);
            return;
        }
        state.selectedAsset = asset.asset;
        state.selectedOption = null;
        var available = asset.options.filter(function (option) { return !option.disabled; });
        if (available.length === 1) state.selectedOption = available[0];
        renderSelectionControls();
        renderCoinOptions('');
        renderNetworkOptions();
        closePaymentPicker('coin', false, false);
        if (available.length > 1) {
            window.setTimeout(function () {
                if (state.open && state.currentView === 'coins' && state.selectedAsset === asset.asset) {
                    openPaymentPicker('network');
                }
            }, 200);
        } else if (dom.networkTrigger && state.open) {
            dom.networkTrigger.focus({ preventScroll: true });
        }
    }

    function selectNetwork(paymentOption) {
        var asset = currentAsset();
        var option = asset && asset.options.find(function (item) {
            return item.paymentOption === paymentOption;
        });
        if (!option || option.disabled) return;
        state.selectedOption = option;
        renderSelectionControls();
        renderNetworkOptions();
        closePaymentPicker('network', true, false);
    }

    function movePickerFocus(list, direction) {
        if (!list) return;
        var items = Array.prototype.slice.call(list.querySelectorAll('.vip-payment-picker__option:not(:disabled)'));
        if (!items.length) return;
        var index = items.indexOf(document.activeElement);
        if (direction === 'first') index = 0;
        else if (direction === 'last') index = items.length - 1;
        else {
            if (index < 0) index = direction > 0 ? -1 : 0;
            index = (index + direction + items.length) % items.length;
        }
        items[index].focus({ preventScroll: true });
    }

    function renderOptions(options) {
        state.options = options;
        state.assets = groupPaymentAssets(options);
        state.selectedAsset = '';
        state.selectedOption = null;
        closePaymentPickers(false, true);
        if (dom.coinList) dom.coinList.replaceChildren();
        if (dom.networkList) dom.networkList.replaceChildren();
        if (dom.empty) dom.empty.hidden = state.assets.some(function (asset) { return !asset.disabled; });
        renderSelectionControls();
        renderCoinOptions('');
        renderNetworkOptions();

        var availableAssets = state.assets.filter(function (asset) { return !asset.disabled; });
        if (availableAssets.length === 1) {
            state.selectedAsset = availableAssets[0].asset;
            var availableNetworks = availableAssets[0].options.filter(function (option) { return !option.disabled; });
            if (availableNetworks.length === 1) state.selectedOption = availableNetworks[0];
            renderSelectionControls();
            renderCoinOptions('');
            renderNetworkOptions();
        }
    }

    function paymentStatus(value) {
        var status = String(value || 'AWAITING_PAYMENT').toUpperCase();
        if (status === 'WAITING' || status === 'PENDING' || status === 'NEW' || status === 'CREATED') return 'AWAITING_PAYMENT';
        if (status === 'DETECTED' || status === 'PAYMENT_FOUND') return 'PAYMENT_DETECTED';
        if (status === 'CONFIRMED' || status === 'PAID' || status === 'SUCCESS' || status === 'COMPLETED') return 'COMPLETED';
        if (status === 'CANCELED') return 'CANCELLED';
        return status;
    }

    function normalizePayment(raw, previous) {
        raw = raw || {};
        previous = previous || {};
        var amountObject = raw.amount && typeof raw.amount === 'object' ? raw.amount : {};
        var target = raw.target && typeof raw.target === 'object' ? raw.target : {};
        var confirmations = raw.confirmations && typeof raw.confirmations === 'object' ? raw.confirmations : {};
        var hasMemoValue = Object.prototype.hasOwnProperty.call(raw, 'memo') || Object.prototype.hasOwnProperty.call(raw, 'tag');
        var hasMemoRequired = Object.prototype.hasOwnProperty.call(raw, 'memoRequired');
        var memo = hasMemoValue ? String(raw.memo != null ? raw.memo : (raw.tag != null ? raw.tag : '')) : String(previous.memo || '');
        return {
            id: String(raw.paymentId || raw.invoiceId || raw.publicId || raw.id || previous.id || ''),
            code: String(raw.code || previous.code || ''),
            status: paymentStatus(raw.status || previous.status),
            targetName: String(target.name || target.displayName || raw.levelName || raw.grantedName || previous.targetName || state.name || ''),
            cryptoAmount: String(amountObject.crypto != null ? amountObject.crypto : (raw.cryptoAmount != null ? raw.cryptoAmount : (raw.requiredAmount != null ? raw.requiredAmount : previous.cryptoAmount || ''))),
            asset: String(amountObject.asset || raw.asset || raw.coin || raw.symbol || previous.asset || '').toUpperCase(),
            sourceAmount: String(amountObject.source != null ? amountObject.source : (amountObject.fiat != null ? amountObject.fiat : (raw.sourceAmount != null ? raw.sourceAmount : (raw.upgradeCostUsd != null ? raw.upgradeCostUsd : previous.sourceAmount || '')))),
            sourceCurrency: String(amountObject.sourceCurrency || amountObject.fiatCurrency || raw.sourceCurrency || previous.sourceCurrency || 'USDT'),
            network: String(raw.network || raw.chain || previous.network || ''),
            address: String(raw.address || raw.paymentAddress || previous.address || ''),
            memo: memo,
            memoRequired: hasMemoRequired ? raw.memoRequired === true : (hasMemoValue ? Boolean(memo.trim()) : previous.memoRequired === true),
            qrPayload: String(raw.qrPayload || raw.paymentUri || previous.qrPayload || raw.address || raw.paymentAddress || previous.address || ''),
            expiresAt: String(raw.expiresAt || raw.expires || previous.expiresAt || ''),
            nextPollMs: Number(raw.nextPollMs || raw.pollAfterMs || previous.nextPollMs || 3000),
            receivedAmount: String(raw.receivedAmount != null ? raw.receivedAmount : previous.receivedAmount || '0'),
            confirmedAmount: String(raw.confirmedAmount != null ? raw.confirmedAmount : previous.confirmedAmount || '0'),
            confirmationsCurrent: Number(confirmations.current != null ? confirmations.current : (raw.confirmationsCurrent != null ? raw.confirmationsCurrent : previous.confirmationsCurrent || 0)),
            confirmationsRequired: Number(confirmations.required != null ? confirmations.required : (raw.confirmationsRequired != null ? raw.confirmationsRequired : previous.confirmationsRequired || 0))
        };
    }

    function renderQr(value) {
        if (!dom.qr) return;
        dom.qr.replaceChildren();
        if (!value || typeof window.QRCode !== 'function') {
            var fallback = document.createElement('span');
            fallback.className = 'vip-payment__qr-fallback';
            fallback.textContent = text('qrUnavailable', 'QR unavailable');
            dom.qr.appendChild(fallback);
            return;
        }
        new window.QRCode(dom.qr, {
            text: value,
            width: 176,
            height: 176,
            colorDark: '#090c0b',
            colorLight: '#ffffff',
            correctLevel: window.QRCode.CorrectLevel ? window.QRCode.CorrectLevel.M : 0
        });
    }

    function renderStatus(payment) {
        var stage = 0;
        var label = text('statusAwaiting', 'Waiting for payment');
        if (payment.status === 'PAYMENT_DETECTED') {
            stage = 1;
            label = text('statusDetected', 'Payment detected');
        } else if (payment.status === 'CONFIRMING') {
            stage = 1;
            label = text('statusConfirming', 'Confirming payment');
        } else if (payment.status === 'COMPLETED') {
            stage = 2;
            label = text('statusCompleted', 'Payment confirmed');
        }
        if (dom.status) dom.status.textContent = label;

        statusNodes.forEach(function (node, index) {
            node.classList.toggle('is-current', index === stage && payment.status !== 'COMPLETED');
            node.classList.toggle('is-complete', index < stage || payment.status === 'COMPLETED');
        });

        if (dom.confirmations) {
            var show = payment.confirmationsRequired > 0 && payment.status !== 'AWAITING_PAYMENT';
            dom.confirmations.hidden = !show;
            dom.confirmations.textContent = show ? payment.confirmationsCurrent + ' / ' + payment.confirmationsRequired : '';
        }
    }

    function isTerminal(payment) {
        return payment && ['COMPLETED', 'EXPIRED', 'FAILED', 'CANCELLED'].indexOf(payment.status) !== -1;
    }

    function renderReceipt(payment) {
        var required = decimalParts(payment.cryptoAmount) ? payment.cryptoAmount : '0';
        var received = decimalParts(payment.receivedAmount) ? payment.receivedAmount : '0';
        var confirmed = decimalParts(payment.confirmedAmount) ? payment.confirmedAmount : '0';
        var receivedComparison = compareDecimal(received, required);
        var confirmedComparison = compareDecimal(confirmed, received);
        var hasReceived = compareDecimal(received, '0') === 1;
        var partial = payment.code.toLowerCase() === 'partial_payment'
            || hasReceived && receivedComparison != null && receivedComparison < 0;
        var showConfirmed = hasReceived && confirmedComparison != null && confirmedComparison !== 0;

        if (dom.received) dom.received.textContent = received;
        if (dom.required) dom.required.textContent = required;
        if (dom.receiptAsset) dom.receiptAsset.textContent = payment.asset;
        if (dom.confirmed) dom.confirmed.textContent = confirmed;
        if (dom.confirmedAsset) dom.confirmedAsset.textContent = payment.asset;
        if (dom.confirmedWrap) dom.confirmedWrap.hidden = !showConfirmed;
        if (dom.partial) dom.partial.hidden = !partial;
        if (dom.missing) dom.missing.textContent = partial ? subtractDecimal(required, received) : '0';
        if (dom.missingAsset) dom.missingAsset.textContent = payment.asset;
    }

    function renderPayment(payment) {
        state.payment = normalizePayment(payment, state.payment);
        payment = state.payment;
        if (!payment.id) throw new Error('Missing payment id');

        if (payment.targetName) {
            state.name = payment.targetName;
            if (dom.name) dom.name.textContent = payment.targetName;
        }
        if (payment.sourceAmount) {
            state.price = [payment.sourceAmount, payment.sourceCurrency].filter(Boolean).join(' ');
            if (dom.price) dom.price.textContent = state.price;
        }

        var exactAmount = [payment.cryptoAmount, payment.asset].filter(Boolean).join(' ');
        state.copyValues.amount = payment.cryptoAmount;
        state.copyValues.address = payment.address;
        var memo = String(payment.memo || '').trim();
        var hasMemo = memo.length > 0;
        state.copyValues.memo = hasMemo ? memo : '';
        if (dom.amount) dom.amount.textContent = exactAmount || '—';
        if (dom.quote) {
            var source = [payment.sourceAmount, payment.sourceCurrency].filter(Boolean).join(' ');
            dom.quote.textContent = [payment.targetName || state.name, source].filter(Boolean).join(' · ');
        }
        if (dom.network) dom.network.textContent = payment.network || '—';
        if (dom.address) dom.address.textContent = payment.address || '—';
        if (dom.memoWrap) dom.memoWrap.hidden = !hasMemo;
        if (dom.memo) dom.memo.textContent = hasMemo ? memo : '';
        if (dom.memoWarning) dom.memoWarning.hidden = !(hasMemo && payment.memoRequired);
        renderQr(payment.qrPayload || payment.address);
        renderReceipt(payment);
        renderStatus(payment);

        if (payment.status === 'COMPLETED') {
            showSuccess(payment);
            return;
        }
        if (payment.status === 'EXPIRED') {
            showError(text('statusExpired', 'Payment expired'), text('paymentExpired', 'This payment has expired. Create a new payment to continue.'));
            return;
        }
        if (payment.status === 'FAILED' || payment.status === 'CANCELLED') {
            showError(text('statusFailed', 'Payment failed'), text('paymentFailed', 'The payment could not be completed. Please create a new payment.'));
            return;
        }

        showView('payment', 'payment');
        setMessage('', false);
        startCountdown();
        schedulePoll(payment.nextPollMs);
    }

    function showSuccess(payment) {
        stopActivity(false);
        state.completed = true;
        if (dom.successLevel) dom.successLevel.textContent = payment.targetName || state.name || 'VIP';
        showView('success', 'success');
        setMessage('', false);
    }

    function showError(title, body) {
        stopActivity(false);
        if (dom.errorTitle) dom.errorTitle.textContent = title || text('statusFailed', 'Unable to continue');
        if (dom.errorText) dom.errorText.textContent = body || text('statusError', 'Unable to check the payment. Please try again.');
        showView('error', state.payment ? 'payment' : 'coins');
        setMessage('', false);
    }

    function formatTime(milliseconds) {
        var seconds = Math.max(0, Math.ceil(milliseconds / 1000));
        var minutes = Math.floor(seconds / 60);
        var rest = seconds % 60;
        return String(minutes).padStart(2, '0') + ':' + String(rest).padStart(2, '0');
    }

    function startCountdown() {
        window.clearTimeout(state.countdownTimer);
        if (!state.payment || !state.payment.expiresAt || !dom.timer) {
            if (dom.timerWrap) dom.timerWrap.hidden = true;
            return;
        }
        if (dom.timerWrap) dom.timerWrap.hidden = false;

        function tick() {
            if (!state.open || document.hidden || !state.payment) return;
            var remaining = new Date(state.payment.expiresAt).getTime() - Date.now();
            if (!Number.isFinite(remaining)) {
                if (dom.timerWrap) dom.timerWrap.hidden = true;
                return;
            }
            dom.timer.textContent = formatTime(remaining);
            if (dom.timerWrap) dom.timerWrap.classList.toggle('is-urgent', remaining > 0 && remaining <= 60000);
            if (remaining <= 0) {
                window.clearTimeout(state.pollTimer);
                pollPayment(true);
                return;
            }
            state.countdownTimer = window.setTimeout(tick, 1000);
        }
        tick();
    }

    function schedulePoll(delay) {
        window.clearTimeout(state.pollTimer);
        if (!state.open || document.hidden || !state.payment || isTerminal(state.payment)) return;
        state.pollTimer = window.setTimeout(function () { pollPayment(false); }, clamp(Number(delay) || 3000, 1500, 15000));
    }

    async function pollPayment(manual) {
        if (state.polling || !state.open || !state.payment || !state.payment.id || isTerminal(state.payment)) return;
        state.polling = true;
        if (dom.refresh) {
            dom.refresh.disabled = true;
            dom.refresh.classList.toggle('is-loading', Boolean(manual));
        }
        var generation = state.requestGeneration;
        var controller = newRequestController();
        state.polling = true;
        try {
            var payload = await fetchJson(dialog.dataset.createUrl.replace(/\/$/, '') + '/' + encodeURIComponent(state.payment.id), {
                method: 'GET',
                credentials: 'same-origin',
                headers: { 'Accept': 'application/json' },
                signal: controller ? controller.signal : undefined
            });
            if (!state.open || generation !== state.requestGeneration) return;
            renderPayment(payload);
        } catch (error) {
            if (isAbort(error) || generation !== state.requestGeneration) return;
            if (manual) setMessage(errorMessage(error, 'statusError'), true);
            schedulePoll(state.payment ? state.payment.nextPollMs : 4000);
        } finally {
            if (state.requestController === controller) state.requestController = null;
            state.polling = false;
            if (dom.refresh) {
                dom.refresh.disabled = false;
                dom.refresh.classList.remove('is-loading');
            }
        }
    }

    async function loadOptions() {
        stopActivity(false);
        state.creating = false;
        state.payment = null;
        state.completed = false;
        state.copyValues = { amount: '', address: '', memo: '' };
        setMessage('', false);
        setGeneratingTitle(text('generatingOptions', 'Loading payment methods'));
        showView('generating', 'coins');

        var generation = ++state.requestGeneration;
        var controller = newRequestController();
        try {
            var separator = dialog.dataset.optionsUrl.indexOf('?') === -1 ? '?' : '&';
            var payload = await fetchJson(dialog.dataset.optionsUrl + separator + 'level=' + encodeURIComponent(state.level), {
                method: 'GET',
                credentials: 'same-origin',
                headers: { 'Accept': 'application/json' },
                signal: controller ? controller.signal : undefined
            });
            if (!state.open || generation !== state.requestGeneration) return;
            updateServerSummary(payload);
            if (payload.activePayment && !isTerminal(normalizePayment(payload.activePayment))) {
                renderPayment(payload.activePayment);
                return;
            }
            renderOptions(normalizeOptions(payload));
            showView('coins', 'coins');
        } catch (error) {
            if (isAbort(error) || generation !== state.requestGeneration) return;
            showError(text('statusFailed', 'Unable to load payment methods'), errorMessage(error, 'loadError'));
        } finally {
            if (state.requestController === controller) state.requestController = null;
        }
    }

    async function createPayment() {
        if (!state.selectedOption || !state.level || !state.open || state.creating) return;
        state.creating = true;
        if (dom.create) dom.create.disabled = true;
        setGeneratingTitle(text('generatingPayment', 'Generating payment address'));
        showView('generating', 'payment');
        setMessage('', false);

        var generation = ++state.requestGeneration;
        var controller = newRequestController();
        try {
            var payload = await fetchJson(dialog.dataset.createUrl, {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                body: JSON.stringify({ level: state.level, paymentOption: state.selectedOption.paymentOption }),
                signal: controller ? controller.signal : undefined
            });
            if (!state.open || generation !== state.requestGeneration) return;
            renderPayment(payload);
        } catch (error) {
            if (isAbort(error) || generation !== state.requestGeneration) return;
            showError(text('statusFailed', 'Unable to create payment'), errorMessage(error, 'createError'));
        } finally {
            if (state.requestController === controller) state.requestController = null;
            state.creating = false;
            if (dom.create && state.currentView === 'coins') dom.create.disabled = !state.selectedOption;
        }
    }

    function resetForOpen(button) {
        stopActivity(true);
        state.level = Number(button.dataset.vipBuy);
        state.code = button.dataset.vipCode || '';
        state.name = button.dataset.vipName || state.code;
        state.price = button.dataset.vipPrice || '';
        state.options = [];
        state.assets = [];
        state.selectedAsset = '';
        state.selectedOption = null;
        closePaymentPickers(false, true);
        state.payment = null;
        state.creating = false;
        state.completed = false;
        state.copyValues = { amount: '', address: '', memo: '' };
        if (dom.name) dom.name.textContent = state.name;
        if (dom.price) dom.price.textContent = state.price;
        if (dom.coinList) dom.coinList.replaceChildren();
        if (dom.networkList) dom.networkList.replaceChildren();
        if (dom.coinSearch) dom.coinSearch.value = '';
        renderSelectionControls();
        if (dom.empty) dom.empty.hidden = true;
        if (dom.create) dom.create.disabled = true;
        setMessage('', false);
        setGeneratingTitle(text('generatingOptions', 'Loading payment methods'));
        showView('generating', 'coins');
    }

    function openDialog(button) {
        resetForOpen(button);
        if (!state.level || state.level < 1) return;
        state.open = true;
        if (typeof dialog.showModal === 'function') dialog.showModal();
        else dialog.setAttribute('open', '');
        state.currentView = '';
        loadOptions();
    }

    function closeDialog() {
        closePaymentPickers(false, true);
        if (typeof dialog.close === 'function') dialog.close();
        else {
            dialog.removeAttribute('open');
            state.open = false;
            stopActivity(true);
        }
    }

    function copyFallback(value) {
        var textarea = document.createElement('textarea');
        textarea.value = value;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        var copied = document.execCommand('copy');
        textarea.remove();
        return copied ? Promise.resolve() : Promise.reject(new Error('Copy failed'));
    }

    function copyValue(kind, button) {
        var value = state.copyValues[kind];
        if (!value) return;
        var promise = navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(value) : copyFallback(value);
        promise.then(function () {
            button.classList.add('is-copied');
            window.setTimeout(function () { button.classList.remove('is-copied'); }, 900);
            if (typeof window.siteToast === 'function') window.siteToast(text('copySuccess', 'Copied'), 'success');
            else setMessage(text('copySuccess', 'Copied'), false);
        }).catch(function () {
            if (typeof window.siteToast === 'function') window.siteToast(text('copyError', 'Unable to copy'), 'error');
            else setMessage(text('copyError', 'Unable to copy'), true);
        });
    }

    document.querySelectorAll('[data-vip-buy]').forEach(function (button) {
        button.addEventListener('click', function () { openDialog(button); });
    });

    dialog.querySelectorAll('[data-vip-dialog-close], [data-vip-dialog-cancel]').forEach(function (button) {
        button.addEventListener('click', closeDialog);
    });

    if (dom.create) dom.create.addEventListener('click', createPayment);
    if (dom.coinTrigger) dom.coinTrigger.addEventListener('click', function () { openPaymentPicker('coin'); });
    if (dom.networkTrigger) dom.networkTrigger.addEventListener('click', function () { openPaymentPicker('network'); });
    if (dom.coinSearch) {
        dom.coinSearch.addEventListener('input', function () { renderCoinOptions(dom.coinSearch.value); });
        dom.coinSearch.addEventListener('keydown', function (event) {
            if (event.key === 'ArrowDown') {
                event.preventDefault();
                movePickerFocus(dom.coinList, 'first');
            }
        });
    }
    if (dom.coinList) {
        dom.coinList.addEventListener('click', function (event) {
            var option = event.target.closest('[data-vip-payment-coin]');
            if (option && dom.coinList.contains(option)) selectCoin(option.dataset.vipPaymentCoin);
        });
    }
    if (dom.networkList) {
        dom.networkList.addEventListener('click', function (event) {
            var option = event.target.closest('[data-vip-payment-option]');
            if (option && dom.networkList.contains(option)) selectNetwork(option.dataset.vipPaymentOption);
        });
    }
    dialog.querySelectorAll('[data-vip-payment-picker-close]').forEach(function (button) {
        button.addEventListener('click', function () {
            closePaymentPicker(button.dataset.vipPaymentPickerClose || state.pickerOpen || 'coin', true, false);
        });
    });
    [dom.coinList, dom.networkList].forEach(function (list) {
        if (!list) return;
        list.addEventListener('keydown', function (event) {
            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                event.preventDefault();
                movePickerFocus(list, event.key === 'ArrowDown' ? 1 : -1);
            } else if (event.key === 'Home' || event.key === 'End') {
                event.preventDefault();
                movePickerFocus(list, event.key === 'Home' ? 'first' : 'last');
            } else if (event.key === 'Escape') {
                event.preventDefault();
                closePaymentPicker(state.pickerOpen, true, false);
            }
        });
    });
    if (dom.refresh) dom.refresh.addEventListener('click', function () {
        window.clearTimeout(state.pollTimer);
        pollPayment(true);
    });
    if (dom.retry) dom.retry.addEventListener('click', loadOptions);
    if (dom.finish) dom.finish.addEventListener('click', function () { window.location.reload(); });

    dialog.addEventListener('click', function (event) {
        var copyButton = event.target.closest('[data-vip-copy]');
        if (copyButton && dialog.contains(copyButton)) {
            copyValue(copyButton.getAttribute('data-vip-copy'), copyButton);
            return;
        }
        if (event.target === dialog) closeDialog();
    });

    dialog.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && state.pickerOpen) {
            event.preventDefault();
            event.stopPropagation();
            closePaymentPicker(state.pickerOpen, true, false);
        }
    });

    dialog.addEventListener('close', function () {
        closePaymentPickers(false, true);
        state.open = false;
        stopActivity(true);
        if (state.completed) window.location.reload();
    });

    document.addEventListener('visibilitychange', function () {
        if (!state.open || !state.payment || isTerminal(state.payment)) return;
        if (document.hidden) {
            stopTimers();
            return;
        }
        startCountdown();
        pollPayment(false);
    });
}());
