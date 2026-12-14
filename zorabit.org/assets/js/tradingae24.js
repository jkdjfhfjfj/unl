var pair_one = $("#one_pair").val().toLowerCase();
var pair_two = $("#two_pair").val().toLowerCase();

var terminal_crypto = pair_one.toUpperCase();
var isAuthorized = $("#user-authorized").val() === "true";
var signInLabel = $("#trading-signin-label").val() || "Log In";
var authRequiredLabel = $("#trading-auth-required-label").val() || "First you have to log in";

function showTradingAuthRequired() {
    noti(authRequiredLabel, "info");
    setTimeout(function () {
        window.location.href = "../signin.html";
    }, 450);
}

if (isAuthorized) {
    $.ajax({
        url: "../api/user/trading",
        type: "POST",
        contentType: 'application/json; charset=UTF-8',
        data: JSON.stringify({
            action: "TIME_DIFFERENCE",
            time: Math.floor(Date.now() / 1000)
        }),
        success: function (response) {
            fetchBinanceAndLoad(Number(response));
        },
        error: function () {
            fetchBinanceAndLoad(0);
        }
    });
} else {
    fetchBinanceAndLoad(0);
}

var pair_price = 0;

function fetchBinanceAndLoad(timeDiff) {
    load("binance.com", timeDiff);
}

function fetchMarketJson(resource, params) {
    const url = new URL("/api/exchange/market/" + resource, window.location.origin);
    Object.entries(params).forEach(([key, value]) => {
        if (value !== undefined && value !== null && value !== "") {
            url.searchParams.set(key, String(value));
        }
    });

    return fetch(url.toString(), {
        credentials: "same-origin",
        headers: {"Accept": "application/json"}
    }).then(async response => {
        const payload = await response.json().catch(() => null);
        if (!response.ok) {
            const message = payload && payload.error
                ? payload.error
                : "Market data request failed with HTTP " + response.status;
            throw new Error(message);
        }
        return payload;
    });
}

function preloaderFadeOutInit() {
    $('.preloader').fadeOut('slow');
}

jQuery(window).on('load', function () {
    (function ($) {
        preloaderFadeOutInit();
    })(jQuery);
});

$(document).ready(function () {
    $("#search_pairs").keyup(function () {
        _this = this;

        $.each($(".coins__item"), function () {
            if ($(this).text().toLowerCase().indexOf($(_this).val().toLowerCase()) === -1) {
                $(this).hide();
            } else {
                $(this).show();
            }
        });
    });
});

function load(domain, timeDiff) {
    if (isAuthorized) {
        $("#orders_table").load("../api/user/trading?action=GET_OPEN_ORDERS");
        $("#orders_history").load("../api/user/trading?action=GET_HISTORY_ORDERS");
    }

    let pairs_value = $("#pairs").val();
    let pairss_one = $("#one_pair").val();
    let pairss_two = $("#two_pair").val();
    let new_pairs = pairss_one + "_" + pairss_two;

    let stable_pump_percent = parseFloat($("#stable_pump_percent").val()) || 0;

    function parsePumpJson(value, fallback) {
        if (value == null || value === "" || value === "null") {
            return fallback;
        }

        try {
            return JSON.parse(value);
        } catch (error) {
            console.log(error);
            return fallback;
        }
    }

    let fast_pumps_json = parsePumpJson(document.getElementById('fast_pumps_json').textContent, []);
    let fast_pumps_active = parsePumpJson(document.getElementById('fast_pumps_active_json').textContent, []);

    function getPumpStateKey() {
        return JSON.stringify({
            stable: stable_pump_percent,
            fast: fast_pumps_json || [],
            active: fast_pumps_active || []
        });
    }
    let fast_pumps_end_time = Number($("#fast_pumps_end_time").val());
    if (fast_pumps_end_time > 0) {
        fast_pumps_end_time = fast_pumps_end_time + (timeDiff * 1000);
    }

//end my

    function addCommas(nStr) {
        nStr += '';
        x = nStr.split('.');
        x1 = x[0];
        x2 = x.length > 1 ? '.' + x[1] : '';
        var rgx = /(\d+)(\d{3})/;
        while (rgx.test(x1)) {
            x1 = x1.replace(rgx, '$1' + ',' + '$2');
        }
        return x1 + x2;
    }

    var tv_chart_height = $(".center-top-ghTgp").height();

    function getPricePrecision(price) {
        price = parseFloat(price);
        if (!isFinite(price)) return 2;
        if (price > 100) return 2;
        if (price >= 1 && price < 100) return 4;
        if (price < 1 && price > 0.001) return 5;
        return 8;
    }

    function formatChartPrice(price) {
        return parseFloat(price).toFixed(getPricePrecision(price));
    }

    const domElement = document.querySelector('#tvchart');
    if (!window.klinecharts || typeof klinecharts.init !== "function") {
        console.error("KLineChart is not loaded");
        return;
    }

    const chartStyleStorageKey = 'trading.chartStyle';
    const chartStyleTypes = {
        candle_solid: klinecharts.CandleType ? klinecharts.CandleType.CandleSolid : 'candle_solid',
        candle_stroke: klinecharts.CandleType ? klinecharts.CandleType.CandleStroke : 'candle_stroke',
        ohlc: klinecharts.CandleType ? klinecharts.CandleType.Ohlc : 'ohlc',
        area: klinecharts.CandleType ? klinecharts.CandleType.Area : 'area'
    };

    function getSavedChartStyle() {
        try {
            const saved = window.localStorage.getItem(chartStyleStorageKey);
            return chartStyleTypes[saved] ? saved : 'candle_solid';
        } catch (error) {
            return 'candle_solid';
        }
    }

    let selectedChartStyle = getSavedChartStyle();

    const chart = klinecharts.init(domElement, {
        locale: 'en-US',
        thousandsSeparator: ',',
        styles: {
            grid: {
                show: true,
                horizontal: { show: true, color: '#1d2127', size: 1, style: 'solid', dashedValue: [2, 2] },
                vertical: { show: true, color: '#1d2127', size: 1, style: 'solid', dashedValue: [2, 2] }
            },
            candle: {
                type: chartStyleTypes[selectedChartStyle],
                bar: {
                    upColor: '#03a66d',
                    downColor: '#F6465D',
                    noChangeColor: '#767f8b',
                    upBorderColor: '#03a66d',
                    downBorderColor: '#F6465D',
                    noChangeBorderColor: '#767f8b',
                    upWickColor: '#03a66d',
                    downWickColor: '#F6465D',
                    noChangeWickColor: '#767f8b'
                },
                priceMark: {
                    last: {
                        show: true,
                        line: { show: true, size: 1, style: 'dashed', dashedValue: [4, 2] },
                        text: {
                            show: true,
                            color: '#ffffff',
                            size: 12,
                            family: 'Roboto-Regular, sans-serif',
                            weight: 'normal',
                            borderStyle: 'solid',
                            borderDashedValue: [2, 2],
                            borderSize: 1,
                            borderColor: '#767f8b',
                            borderRadius: 2,
                            paddingLeft: 4,
                            paddingRight: 4,
                            paddingTop: 4,
                            paddingBottom: 4
                        }
                    }
                }
            },
            indicator: {
                ohlc: {
                    upColor: '#03a66d',
                    downColor: '#F6465D',
                    noChangeColor: '#767f8b'
                },
                bars: [
                    {
                        upColor: 'rgba(3, 166, 109, .35)',
                        downColor: 'rgba(246, 70, 93, .35)',
                        noChangeColor: 'rgba(118, 127, 139, .35)'
                    }
                ],
                lines: [
                    { color: '#f0b90b', size: 1 },
                    { color: '#d84fa8', size: 1 },
                    { color: '#8f7df7', size: 1 },
                    { color: '#4f8cff', size: 1 }
                ]
            },
            xAxis: {
                axisLine: { show: true, color: '#1d2127', size: 1 },
                tickLine: { show: true, color: '#1d2127', size: 1, length: 3 },
                tickText: { show: true, color: '#515964', size: 12, family: 'Roboto-Regular, sans-serif', weight: 'normal' }
            },
            yAxis: {
                axisLine: { show: true, color: '#1d2127', size: 1 },
                tickLine: { show: true, color: '#1d2127', size: 1, length: 3 },
                tickText: { show: true, color: '#515964', size: 12, family: 'Roboto-Regular, sans-serif', weight: 'normal' }
            },
            crosshair: {
                show: true,
                horizontal: {
                    show: true,
                    line: { show: true, color: '#767f8b', size: 1, style: 'solid', dashedValue: [4, 2] },
                    text: { show: true, color: '#ffffff', size: 12, family: 'Roboto-Regular, sans-serif', weight: 'normal' }
                },
                vertical: {
                    show: true,
                    line: { show: true, color: '#767f8b', size: 1, style: 'dashed', dashedValue: [4, 2] },
                    text: { show: true, color: '#ffffff', size: 12, family: 'Roboto-Regular, sans-serif', weight: 'normal' }
                }
            }
        }
    });

    if (chart == null) {
        console.error("KLineChart init failed");
        return;
    }

    chart.setPriceVolumePrecision(2, 2);
    chart.setOffsetRightDistance(12);
    chart.setBarSpace(8);

    const chartIndicators = new Map();
    const movingAveragePaneId = chart.createIndicator({
        name: 'MA',
        calcParams: [7, 25, 99]
    }, true, {
        id: 'candle_pane'
    });
    if (movingAveragePaneId != null) {
        chartIndicators.set('MA', {paneId: movingAveragePaneId});
    }

    const volumePaneId = chart.createIndicator('VOL', false, {
        id: 'trade-volume',
        height: Math.max(72, Math.floor(tv_chart_height * 0.18)),
        minHeight: 60
    });
    if (volumePaneId != null) {
        chartIndicators.set('VOL', {paneId: volumePaneId});
    }

    function closeChartToolMenus(toolbar) {
        toolbar.querySelectorAll('.chart__tool-menu.open').forEach(menu => {
            menu.classList.remove('open');
            const dropdown = menu.querySelector('.chart__tool-dropdown');
            if (dropdown) {
                dropdown.removeAttribute('style');
            }
            const trigger = menu.querySelector('[data-chart-menu]');
            if (trigger) {
                trigger.setAttribute('aria-expanded', 'false');
            }
        });
    }

    function positionChartToolDropdown(menu) {
        const dropdown = menu.querySelector('.chart__tool-dropdown');
        if (!dropdown) return;

        const rect = menu.getBoundingClientRect();
        const width = 112;
        const left = Math.max(8, Math.min(window.innerWidth - width - 8, rect.right - width));
        const top = Math.max(8, Math.min(window.innerHeight - 260, rect.bottom + 8));
        dropdown.style.position = 'fixed';
        dropdown.style.left = left + 'px';
        dropdown.style.top = top + 'px';
        dropdown.style.right = 'auto';
    }

    function syncChartToolbarIndicators(toolbar) {
        toolbar.querySelectorAll('[data-chart-indicator]').forEach(button => {
            button.classList.toggle('active', chartIndicators.has(button.dataset.chartIndicator));
        });
    }

    function toggleChartIndicator(button, toolbar) {
        const name = button.dataset.chartIndicator;
        if (!name) return;

        const active = chartIndicators.get(name);
        if (active) {
            chart.removeIndicator(active.paneId, name);
            chartIndicators.delete(name);
            syncChartToolbarIndicators(toolbar);
            chart.resize();
            return;
        }

        const isMainPane = button.dataset.chartStack === 'true';
        const paneId = isMainPane
            ? chart.createIndicator(name, true, { id: 'candle_pane' })
            : chart.createIndicator(name, false, {
                id: 'trade-indicator-' + name.toLowerCase(),
                height: name === 'VOL' ? Math.max(72, Math.floor(tv_chart_height * 0.18)) : 112,
                minHeight: 60
            });

        if (paneId != null) {
            chartIndicators.set(name, {paneId});
            syncChartToolbarIndicators(toolbar);
            chart.resize();
        }
    }

    function removeChartIndicators(toolbar) {
        chartIndicators.forEach((indicator, name) => {
            chart.removeIndicator(indicator.paneId, name);
        });
        chartIndicators.clear();
        syncChartToolbarIndicators(toolbar);
        chart.resize();
    }

    function downloadChartPicture() {
        const url = chart.getConvertPictureUrl(true, 'png', '#0f1318');
        const link = document.createElement('a');
        link.href = url;
        link.download = symbol + '_' + getSelectedInterval() + '_chart.png';
        document.body.appendChild(link);
        link.click();
        link.remove();
    }

    function setupChartToolbar() {
        const toolbar = document.querySelector('[data-chart-toolbar]');
        if (!toolbar) return;

        syncChartToolbarIndicators(toolbar);
        toolbar.addEventListener('click', function (event) {
            const button = event.target.closest('button');
            if (!button || !toolbar.contains(button)) return;

            event.preventDefault();

            if (button.dataset.chartMenu) {
                const menu = button.closest('.chart__tool-menu');
                const isOpen = menu.classList.contains('open');
                closeChartToolMenus(toolbar);
                menu.classList.toggle('open', !isOpen);
                button.setAttribute('aria-expanded', String(!isOpen));
                if (!isOpen) {
                    positionChartToolDropdown(menu);
                }
                return;
            }

            closeChartToolMenus(toolbar);

            if (button.dataset.chartOverlay) {
                toolbar.querySelectorAll('[data-chart-overlay].active').forEach(activeButton => activeButton.classList.remove('active'));
                button.classList.add('active');
                chart.createOverlay(button.dataset.chartOverlay);
                return;
            }

            if (button.dataset.chartIndicator) {
                toggleChartIndicator(button, toolbar);
                return;
            }

            switch (button.dataset.chartAction) {
                case 'removeOverlays':
                    chart.removeOverlay();
                    toolbar.querySelectorAll('[data-chart-overlay].active').forEach(activeButton => activeButton.classList.remove('active'));
                    break;
                case 'removeIndicators':
                    removeChartIndicators(toolbar);
                    break;
                case 'realtime':
                    chart.scrollToRealTime(250);
                    break;
                case 'screenshot':
                    downloadChartPicture();
                    break;
            }
        });

        document.addEventListener('click', function (event) {
            if (!toolbar.contains(event.target)) {
                closeChartToolMenus(toolbar);
            }
        });
    }

    setupChartToolbar();

    window.addEventListener('resize', function () {
        chart.resize();
    });

    //1m 3m 5m 15m 30m 1h 2h 4h 6h 8h 12h 1d 3d 1w 1M

    var symbol = document.querySelector('#var_for_chart').getAttribute('symbol')
    var customSymbol = document.querySelector('#var_for_chart').getAttribute('customSymbol')

    if (customSymbol == '') {
        customSymbol = symbol
    } else {
        symbol = document.querySelector('#var_for_chart').getAttribute('customSymbol')
        customSymbol = document.querySelector('#var_for_chart').getAttribute('symbol')
    }

    var pairs_for_ajax = $("#get_pairs_for_js").val();

//start my
//todo: time
    function get_percent(data) {
        let price = data + (data * stable_pump_percent);
        if (fast_pumps_active && fast_pumps_active !== 0 && fast_pumps_active.length > 0) {
            for (let fastPumpsActiveElement of fast_pumps_active) {
                price = price + (price * fastPumpsActiveElement);
            }
        }
        return price;
    }

    function get_stable_percent(data) {
        return data + (data * stable_pump_percent);
    }

    function updateTradingBalance() {
        if (!isAuthorized) {
            return;
        }

        $.ajax({
            url: "../api/user/trading",
            type: "POST",
            contentType: "application/json",
            data: JSON.stringify({
                action: "GET_TRADING_BALANCE",
                coin: terminal_crypto + "_" + pair_two.toUpperCase()
            }),
            success: function (response) {
                var json;
                try {
                    json = typeof response === "string" ? JSON.parse(response) : response;
                } catch (error) {
                    return;
                }

                var crypto_balance = json && json['crypto_balance'] != null
                    ? String(json['crypto_balance'])
                    : "0";

                var parsedBalance = Number(json && json['my_balance']);
                var my_balance = isFinite(parsedBalance) ? fixNumber(parsedBalance, 2) : "0.00";

                $("#sell_available").html(crypto_balance);
                $("#sell_available2").html(crypto_balance);
                $("#sell_available3").html(crypto_balance);
                $("#buy_available").html(my_balance);
                $("#buy_available2").html(my_balance);
                $("#buy_available3").html(my_balance);
                $("#usdt_balance").val(my_balance <= 0 ? '0.00' : my_balance);
            }
        });
    }

    updateTradingBalance();

    var last_currency_price = 0;

    function getLiveKlineVolume(kline) {
        let volume = parseFloat(kline && kline.v);
        if (!isFinite(volume)) {
            volume = cdata.length > 0 && isFinite(parseFloat(cdata[cdata.length - 1].volume))
                ? parseFloat(cdata[cdata.length - 1].volume)
                : 0;
        }
        return get_stable_percent(volume);
    }

    function handleChartUpdate(onmessage) {
        let resp_socket = JSON.parse(onmessage.data);
        if (!resp_socket || !resp_socket.k || cdata.length === 0) {
            return;
        }

        let time = Math.floor(resp_socket.k.t / 1000);
        let closeTime = Math.floor(resp_socket.k.T / 1000);
        let oldClosePrice = cdata[cdata.length - 1].close;
        let volume = getLiveKlineVolume(resp_socket.k);

        $.ajax({
            url: "/api/exchange/trading-status",
            type: "POST",
            contentType: 'application/json; charset=UTF-8',
            data: JSON.stringify({
                pairs: pairs_for_ajax,
                open_time: time + timeDiff,
                close_time: closeTime + timeDiff,
                close_price: oldClosePrice
            }),
            success: function (response) {
                try {
                    if (response.startsWith('status')) {
                        const previousPumpState = getPumpStateKey();
                        let data = response.split("\n");
                        document.getElementById("fast_pumps_json").textContent = data[1] || "[]";
                        document.getElementById("fast_pumps_active_json").textContent = data[2] || "[]";
                        document.getElementById("fast_pumps_end_time").value = data[3] || "-1";
                        if (data.length > 4) {
                            stable_pump_percent = parseFloat(data[4]) || 0;
                            $("#stable_pump_percent").val(stable_pump_percent);
                        }

                        fast_pumps_json = parsePumpJson(document.getElementById('fast_pumps_json').textContent, []);
                        fast_pumps_active = parsePumpJson(document.getElementById('fast_pumps_active_json').textContent, []);
                        const pumpStateChanged = previousPumpState !== getPumpStateKey();
                        if (pumpStateChanged) {
                            reloadChartData();
                        }
                        fast_pumps_end_time = Number($("#fast_pumps_end_time").val());
                        if (fast_pumps_end_time > 0) {
                            fast_pumps_end_time = fast_pumps_end_time + (timeDiff * 1000);
                        }

                        close = get_stable_percent(parseFloat(resp_socket.k.c));
                        high = get_stable_percent(parseFloat(resp_socket.k.h));
                        low = get_stable_percent(parseFloat(resp_socket.k.l));
                        open = get_stable_percent(parseFloat(resp_socket.k.o));
                        let percents = findKlinePumpPercents(time + timeDiff, closeTime + timeDiff);
                        open += open * percents[0];
                        close += close * (percents[0] + percents[1]);
                        if (percents[1] >= 0) {
                            high += high * (percents[0] + percents[1]);
                            low += low * (percents[0]);
                        } else {
                            high += high * (percents[0]);
                            low += low * (percents[0] + percents[1]);
                        }
                        high = Math.max(high, open, close);
                        low = Math.min(low, open, close);

                        var fixed_price = formatChartPrice(close);

                        rez = {
                            time: time,
                            open: open,
                            high: high,
                            low: low,
                            close: close,
                            volume: volume
                        };
                        upsertCandle(rez);


                        $("#c_i_p_ajax_sp2").html(fixed_price);
                        $("#aj_live_price_3").html(fixed_price);
                        var new_symbol = pairs_value;
                        $('html head').find('title').text("$" + addCommas(fixed_price) + " - " + symbol);
                        var up = pair_price <= close;
                        pair_price = close;
                        updateBuyAvailable(false);
                        updateSellAvailable(false);
                        $("#c_i_p_ajax_sp2").removeClass(["plus", "minus"]).addClass(up ? 'plus' : 'minus');

                        // $("#aj_live_new_price_block_2").html("$" + fixed_price);
                        $("#aj_live_new_price_block_1").html(fixed_price);
                        $("#aj_live_new_price_block_1").css('color', up ? '#03a66d' : '#F6465D');
                        $("#price-svg").attr('src', up ? '../assets/img/trading/arrow-up.svg' : '../assets/img/trading/arrow-down.svg');

                        $("#currency_in_list_" + new_symbol).html(fixed_price);

                        if (last_currency_price < pair_price || last_currency_price === 0) {
                            $("#price_block_minus_plus").removeClass("order__info-price-minus");
                            $("#price_block_minus_plus").removeClass("order__info-price-plus");

                            $("#price_block_minus_plus").addClass("order__info-price-plus");
                        } else {
                            $("#price_block_minus_plus").removeClass("order__info-price-minus");
                            $("#price_block_minus_plus").removeClass("order__info-price-plus");

                            $("#price_block_minus_plus").addClass("order__info-price-minus");
                        }

                        last_currency_price = pair_price;
                    } else if (response == 'false') {
                        //todo: closeTime?

                        high = get_stable_percent(parseFloat(resp_socket.k.h));
                        low = get_stable_percent(parseFloat(resp_socket.k.l));
                        //todo: ОЧЕНЬ ВАЖНО! Для пампов менять местами k.c -> k.o
                        //k.o / k.c
                        close = get_stable_percent(parseFloat(resp_socket.k.c));
                        open = get_stable_percent(parseFloat(resp_socket.k.o));

                        rez = {
                            time: time,
                            open: open,
                            high: high,
                            low: low,
                            close: close,
                            volume: volume
                        };

                        upsertCandle(rez)

                        var fixed_price = formatChartPrice(close);

                        $("#c_i_p_ajax_sp2").html(fixed_price);
                        $("#aj_live_price_3").html(fixed_price);
                        var new_symbol = pairs_value;
                        $('html head').find('title').text("$" + addCommas(fixed_price) + " - " + symbol);
                        var up = pair_price <= parseFloat(close);
                        pair_price = parseFloat(close);
                        updateBuyAvailable(false);
                        updateSellAvailable(false);
                        $("#c_i_p_ajax_sp2").removeClass(["plus", "minus"]).addClass(up ? 'plus' : 'minus');

                        // $("#aj_live_new_price_block_2").html("$" + pair_price);
                        $("#aj_live_new_price_block_1").html(pair_price);
                        $("#aj_live_new_price_block_1").css('color', up ? '#03a66d' : '#F6465D');
                        $("#price-svg").attr('src', up ? '../assets/img/trading/arrow-up.svg' : '../assets/img/trading/arrow-down.svg');

                        $("#currency_in_list_" + new_symbol).html(pair_price);

                        if (last_currency_price < pair_price || last_currency_price === 0) {
                            $("#price_block_minus_plus").removeClass("order__info-price-minus");
                            $("#price_block_minus_plus").removeClass("order__info-price-plus");

                            $("#price_block_minus_plus").addClass("order__info-price-plus");
                        } else {
                            $("#price_block_minus_plus").removeClass("order__info-price-minus");
                            $("#price_block_minus_plus").removeClass("order__info-price-plus");

                            $("#price_block_minus_plus").addClass("order__info-price-minus");
                        }

                        last_currency_price = pair_price;
                    } else {
                        open = oldClosePrice;
                        low = open;
                        close = parseFloat(response);
                        high = close;

                        rez = {
                            time: time,
                            open: open,
                            high: high,
                            low: low,
                            close: close,
                            volume: volume
                        };

                        upsertCandle(rez);

                        var fixed_price = formatChartPrice(close);

                        $("#c_i_p_ajax_sp2").html(fixed_price);
                        $("#aj_live_price_3").html(fixed_price);
                        var new_symbol = pairs_value;
                        $('html head').find('title').text("$" + addCommas(fixed_price) + " - " + symbol);
                        var up = pair_price <= close;
                        pair_price = close;
                        updateBuyAvailable(false);
                        updateSellAvailable(false);
                        $("#c_i_p_ajax_sp2").removeClass(["plus", "minus"]).addClass(up ? 'plus' : 'minus');

                        last_currency_price = pair_price;
                    }
                    oldClosePrice = close;
                } catch (error) {
                    console.log(error);
                }
            }
        });
    }


    function findKlinePumpPercent(openTime, closeTime) {
        if (fast_pumps_json !== 'null' && fast_pumps_json != null && typeof fast_pumps_json !== "undefined") {
            for (let pump of fast_pumps_json) {
                let pumpTime = pump["time"] + timeDiff;
                if (pumpTime >= openTime && pumpTime <= closeTime) {
                    return parseFloat(pump["percent"]);
                }
            }
        }
        return 0;
    }

    function findKlinePumpPercents(openTime, closeTime) {
        let old = 0;
        let nevv = 0;
        if (fast_pumps_json !== 'null' && fast_pumps_json != null && typeof fast_pumps_json !== "undefined") {
            for (let pump of fast_pumps_json) {
                let pumpTime = pump["time"] + timeDiff;
                if (closeTime < pumpTime) continue;
                if (openTime >= pumpTime) {
                    old += parseFloat(pump["percent"]);
                } else {
                    nevv += parseFloat(pump["percent"]);
                }
                // if (pumpTime >= openTime && pumpTime <= closeTime) {
                //     return parseFloat(pump["percent"]);
                // }
            }
        }
        return [old, nevv];
    }

    function fixNumber(number, decimalPlaces) {
        var stringNumber = number.toString();

        var decimalPosition = stringNumber.indexOf('.');

        if (decimalPosition !== -1) {
            stringNumber = stringNumber.slice(0, decimalPosition + 1 + decimalPlaces);
        }

        var truncatedNumber = parseFloat(stringNumber);

        if (isNaN(truncatedNumber) || !isFinite(truncatedNumber) || number.toString().toLowerCase().includes('e-')) {
            truncatedNumber = 0;
        }

        return truncatedNumber;
    }

    var cdata = [];
    var step = 0;

    function toKLineData(d) {
        if (!d) return d;
        return Object.assign({}, d, {
            timestamp: d.timestamp || (Number(d.time) * 1000)
        });
    }

    function mergeKlineData(current, incoming) {
        const map = new Map();
        current.concat(incoming).forEach(item => {
            if (item && item.time != null) {
                map.set(Number(item.time), item);
            }
        });
        return Array.from(map.values()).sort((a, b) => a.time - b.time);
    }

    function updateChartPrecision(price) {
        chart.setPriceVolumePrecision(getPricePrecision(price), 2);
    }

    function setChartData(dataList) {
        if (!Array.isArray(dataList) || dataList.length === 0) {
            return;
        }

        updateChartPrecision(dataList[dataList.length - 1].close);
        chart.applyNewData(dataList.map(toKLineData), dataList.length >= 1000);
    }

    function updateChartCandle(candle) {
        if (!candle) {
            return;
        }

        updateChartPrecision(candle.close);
        chart.updateData(toKLineData(candle));
    }

    function upsertCandle(candle) {
        if (!candle) {
            return;
        }

        candle = toKLineData(candle);
        if (cdata.length > 0 && cdata[cdata.length - 1].time === candle.time) {
            cdata[cdata.length - 1] = candle;
        } else {
            cdata.push(candle);
            cdata.sort((a, b) => a.time - b.time);
        }

        updateChartCandle(candle);
    }

    let chartReloadInProgress = false;
    function reloadChartData() {
        if (chartReloadInProgress) {
            return;
        }

        chartReloadInProgress = true;
        fetchData(cdata_l => {
            setChartData(cdata_l);
            chartReloadInProgress = false;
        });
    }

    function fetchData(callback) {
        cdata = [];
        getKlinesDataTo(0, callback);
    }

    function getKlinesDataTo(end, callback, onlyChunk) {
        let interval = getSelectedInterval();
        const request = {
            symbol: pairs_value,
            interval: interval,
            limit: 1000
        };
        if (end > 0) {
            request.endTime = Math.floor(end);
        }

        fetchMarketJson("klines", request)
            .then(json => {
                if (!Array.isArray(json)) {
                    console.error("Unexpected kline response", json);
                    callback([]);
                    return;
                }

                const chunk = [];
                for (let i = 0; i < json.length; i++) {
                    let kline = json[i];

                    let openTime = Math.floor(new Number(kline[0]) / 1000);
                    let closeTime = Math.floor(new Number(kline[6]) / 1000);

                    let open = get_stable_percent(parseFloat(kline[1]));
                    let close = get_stable_percent(parseFloat(kline[4]));
                    let high = get_stable_percent(parseFloat(kline[2]));
                    let low = get_stable_percent(parseFloat(kline[3]));
                    let volume = get_stable_percent(parseFloat(kline[5]));

                    let percents = findKlinePumpPercents(openTime + timeDiff, closeTime + timeDiff);

                    open += open * percents[0];
                    close += close * (percents[0] + percents[1]);

                    if (percents[1] >= 0) {
                        high += high * (percents[0] + percents[1]);
                        low += low * percents[0];
                    } else {
                        high += high * percents[0];
                        low += low * (percents[0] + percents[1]);
                    }

                    chunk.push({
                        "time": openTime,
                        "timestamp": openTime * 1000,
                        "open": open,
                        "high": high,
                        "low": low,
                        "close": close,
                        "volume": volume,
                        "opentime": Number(kline[0])
                    });
                }

                chunk.sort((a, b) => a.time - b.time);
                cdata = mergeKlineData(cdata, chunk);
                callback(onlyChunk ? chunk : cdata);
            })
            .catch(error => {
                console.error(error);
                callback([]);
                chartReloadInProgress = false;
            });
    }

    let wsLiveChart;

    function getSelectedInterval() {
        const active = document.querySelector('.chart__time-option.active');
        return active ? active.dataset.value : '1d';
    }

    function syncChartIntervalSelect() {
        const active = document.querySelector('.chart__time-option.active');
        const value = document.querySelector('[data-chart-interval-value]');
        if (active && value) {
            value.textContent = active.textContent.trim();
        }

        document.querySelectorAll('.chart__time-option').forEach(option => {
            option.setAttribute('aria-selected', String(option.classList.contains('active')));
        });
    }

    function setChartIntervalMenuOpen(selector, isOpen) {
        if (!selector) return;
        selector.classList.toggle('open', isOpen);
        const trigger = selector.querySelector('[data-chart-interval-trigger]');
        if (trigger) {
            trigger.setAttribute('aria-expanded', String(isOpen));
        }
    }

    function reloadChartForSelectedInterval() {
        if (wsLiveChart !== undefined && wsLiveChart != null) {
            wsLiveChart.close();
        }

        cdata = [];
        fetchData(async cdata_l => {
            setChartData(cdata_l);
            if (cdata_l.length === 0) {
                return;
            }
            if (cdata_l[cdata_l.length - 1]['close'] > 100) {
                priceUpdate = parseFloat(cdata_l[cdata_l.length - 1]['close']).toFixed(2);
            }
            if (cdata_l[cdata_l.length - 1]['close'] >= 1 && cdata_l[cdata_l.length - 1]['close'] < 100) {
                priceUpdate = parseFloat(cdata_l[cdata_l.length - 1]['close']).toFixed(4);
            }
            if (cdata_l[cdata_l.length - 1]['close'] < 1 && cdata_l[cdata_l.length - 1]['close'] > 0.001) {
                priceUpdate = parseFloat(cdata_l[cdata_l.length - 1]['close']).toFixed(5);
            }
            if (cdata_l[cdata_l.length - 1]['close'] < 0.001) {
                priceUpdate = parseFloat(cdata_l[cdata_l.length - 1]['close']).toFixed(8);
            }
            wsLiveChart = new WebSocket('wss://stream.' + domain + ':9443/ws/' + symbol.toLowerCase() + '@kline_' + getSelectedInterval());
            wsLiveChart.onopen = function () {};
            wsLiveChart.onmessage = handleChartUpdate;
        });
    }

    function setupChartIntervalSelect() {
        const selector = document.querySelector('[data-chart-interval-select]');
        if (!selector) return;

        const trigger = selector.querySelector('[data-chart-interval-trigger]');
        syncChartIntervalSelect();

        if (trigger) {
            trigger.addEventListener('click', function (event) {
                event.preventDefault();
                event.stopPropagation();
                setChartIntervalMenuOpen(selector, !selector.classList.contains('open'));
            });
        }

        selector.querySelectorAll('.chart__time-option').forEach(option => {
            option.addEventListener('click', function (event) {
                event.preventDefault();
                event.stopPropagation();

                if (option.classList.contains('active')) {
                    setChartIntervalMenuOpen(selector, false);
                    return;
                }

                selector.querySelectorAll('.chart__time-option.active').forEach(active => active.classList.remove('active'));
                option.classList.add('active');
                syncChartIntervalSelect();
                setChartIntervalMenuOpen(selector, false);
                reloadChartForSelectedInterval();
            });
        });

        document.addEventListener('click', function (event) {
            if (!selector.contains(event.target)) {
                setChartIntervalMenuOpen(selector, false);
            }
        });
    }

    function syncChartStyleSelect() {
        const selector = document.querySelector('[data-chart-style-select]');
        if (!selector) return;

        const active = selector.querySelector('.chart__style-option.active');
        const value = selector.querySelector('[data-chart-style-value]');
        if (active && value) {
            value.textContent = active.textContent.trim();
        }

        selector.querySelectorAll('.chart__style-option').forEach(option => {
            option.setAttribute('aria-selected', String(option.classList.contains('active')));
        });
    }

    function setChartStyleMenuOpen(selector, isOpen) {
        if (!selector) return;
        selector.classList.toggle('open', isOpen);
        const trigger = selector.querySelector('[data-chart-style-trigger]');
        if (trigger) {
            trigger.setAttribute('aria-expanded', String(isOpen));
        }
    }

    function applyChartStyle(styleName) {
        const type = chartStyleTypes[styleName] || chartStyleTypes.candle_solid;
        selectedChartStyle = chartStyleTypes[styleName] ? styleName : 'candle_solid';
        chart.setStyles({
            candle: {
                type: type
            }
        });
        chart.resize();

        try {
            window.localStorage.setItem(chartStyleStorageKey, selectedChartStyle);
        } catch (error) {
        }
    }

    function setupChartStyleSelect() {
        const selector = document.querySelector('[data-chart-style-select]');
        if (!selector) return;

        const savedOption = selector.querySelector('[data-chart-style="' + selectedChartStyle + '"]');
        if (savedOption) {
            selector.querySelectorAll('.chart__style-option.active').forEach(active => active.classList.remove('active'));
            savedOption.classList.add('active');
        }
        syncChartStyleSelect();

        const trigger = selector.querySelector('[data-chart-style-trigger]');
        if (trigger) {
            trigger.addEventListener('click', function (event) {
                event.preventDefault();
                event.stopPropagation();
                setChartStyleMenuOpen(selector, !selector.classList.contains('open'));
            });
        }

        selector.querySelectorAll('.chart__style-option').forEach(option => {
            option.addEventListener('click', function (event) {
                event.preventDefault();
                event.stopPropagation();

                if (option.classList.contains('active')) {
                    setChartStyleMenuOpen(selector, false);
                    return;
                }

                selector.querySelectorAll('.chart__style-option.active').forEach(active => active.classList.remove('active'));
                option.classList.add('active');
                syncChartStyleSelect();
                setChartStyleMenuOpen(selector, false);
                applyChartStyle(option.dataset.chartStyle);
            });
        });

        document.addEventListener('click', function (event) {
            if (!selector.contains(event.target)) {
                setChartStyleMenuOpen(selector, false);
            }
        });
    }

    setupChartIntervalSelect();
    setupChartStyleSelect();

    fetchData(async cdata_l => {
        setChartData(cdata_l);
        if (cdata_l.length === 0) {
            return;
        }

        //UPDATE PRICE FROM LEFT, STAT PRICE AND BEST PRICE
        if (cdata_l[cdata_l.length - 1]['close'] > 100) {
            priceUpdate = parseFloat(cdata_l[cdata_l.length - 1]['close']).toFixed(2);
        }
        if (cdata_l[cdata_l.length - 1]['close'] >= 1 && cdata_l[cdata_l.length - 1]['close'] < 100) {
            priceUpdate = parseFloat(cdata_l[cdata_l.length - 1]['close']).toFixed(4);
        }
        if (cdata_l[cdata_l.length - 1]['close'] < 1 && cdata_l[cdata_l.length - 1]['close'] > 0.001) {
            priceUpdate = parseFloat(cdata_l[cdata_l.length - 1]['close']).toFixed(5);
        }
        if (cdata_l[cdata_l.length - 1]['close'] < 0.001) {
            priceUpdate = parseFloat(cdata_l[cdata_l.length - 1]['close']).toFixed(8);
        }

        let loadingInProccess = false;
        chart.setLoadDataCallback(function (params) {
            if (params.type !== 'forward') {
                params.callback([], false);
                return;
            }

            if (loadingInProccess) {
                params.callback([], true);
                return;
            }

            if (!params.data || !params.data.opentime) {
                params.callback([], false);
                return;
            }

            loadingInProccess = true;
            getKlinesDataTo(Number(params.data.opentime) - 1, cdl => {
                loadingInProccess = false;
                params.callback(cdl.map(toKLineData), cdl.length >= 1000);
            }, true);
        });

        wsLiveChart = new WebSocket('wss://stream.' + domain + ':9443/ws/' + symbol.toLowerCase() + '@kline_' + getSelectedInterval());
        wsLiveChart.onopen = function () {};
        wsLiveChart.onmessage = handleChartUpdate;


        leftpairList = document.querySelectorAll('.link'); //document.querySelectorAll('.link')[27].childNodes[3].innerText = 11

        btc_pairs_label = document.querySelectorAll('#btc_pairs_label');
        eth_pairs_label = document.querySelectorAll('#eth_pairs_label');
        usdt_pairs_label = document.querySelectorAll('#usdt_pairs_label');

        btcPairs = document.querySelectorAll('.BTC');
        ethPairs = document.querySelectorAll('.ETH');
        usdtPairs = document.querySelectorAll('.USDT');

        btc_pairs_label.forEach(element => {
            element.onclick = function () {
                for (i = 0; i < ethPairs.length; i++) {
                    ethPairs[i].style.display = 'none';
                }
                for (i = 0; i < usdtPairs.length; i++) {
                    usdtPairs[i].style.display = 'none';
                }
                for (i = 0; i < btcPairs.length; i++) {
                    btcPairs[i].style.display = 'table-row';
                }
                document.querySelector('#underline_bar').style.left = "90px";
            }
        });

        eth_pairs_label.forEach(element => {
            element.onclick = function () {
                for (i = 0; i < btcPairs.length; i++) {
                    btcPairs[i].style.display = 'none';
                }
                for (i = 0; i < usdtPairs.length; i++) {
                    usdtPairs[i].style.display = 'none';
                }
                for (i = 0; i < ethPairs.length; i++) {
                    ethPairs[i].style.display = 'table-row';
                }
                document.querySelector('#underline_bar').style.left = "158px";
            }
        });

        usdt_pairs_label.forEach(element => {
            element.onclick = function () {
                for (i = 0; i < ethPairs.length; i++) {
                    ethPairs[i].style.display = 'none';
                }
                for (i = 0; i < btcPairs.length; i++) {
                    btcPairs[i].style.display = 'none';
                }
                for (i = 0; i < usdtPairs.length; i++) {
                    usdtPairs[i].style.display = 'table-row';
                }
                document.querySelector('#underline_bar').style.left = "12px";
            }
        });

        for (i = 0; i < btcPairs.length; i++) {
            btcPairs[i].style.display = 'none';
        }

        for (i = 0; i < ethPairs.length; i++) {
            ethPairs[i].style.display = 'none';
        }

        link = document.querySelectorAll('.link');
        link.forEach(element => {
            element.onclick = function () {
                document.location.href = '../profile/trading?currency=' + element.id;
            }
        });

// Auto calculate prices from buy and sell inputs

        var sign_in = $("#user-authorized").val();

        if (!isAuthorized) {
            $(".order_btn-fbGht > div").text(signInLabel);
            $(".order_btn-fbGht").on("click.tradingAuth", function (event) {
                event.preventDefault();
                event.stopImmediatePropagation();
                showTradingAuthRequired();
                return false;
            });
        }

        var user_balance = $("#" + pair_two + "_balance").val();
        var user_available = 0;

        /*$(document).ready(function () {
            setInterval(function () {
                user_balance = $("#" + pair_two + "_balance").val();

                user_available = fixNumber(user_balance);

                $("#buy_available").html(user_available);
                $("#buy_available2").html(user_available);
                $("#buy_available3").html(user_available);

            }, 1500);
        });*/
//buy
        $('#buy_amount_input').keyup(function (e) {
            buyBy = "input"
            updateBuyAvailable(false);
        });

//sell
        $('#sell_amount_input').keyup(function (e) {
            sellBy = "input";
            updateSellAvailable(false);
        });

        // ---------------- Sell and Buy buttons -----------------------//
        $("#btn_buy").on("click", function () {
            var range_val_buy = $(".order__slider-buy-market").val();
            var available_usd = $("#buy_available2").html();
            available_usd = parseFloat(available_usd);

            if (available_usd == 0) {
                noti(getMessage('trading.no.balance'), "error");
            } else {
                var buyAmount = $("#buy_amount_input").val();
                var result_change = buyAmount !== '' && parseFloat(buyAmount) > 0 ? parseFloat(buyAmount) : available_usd / 100 * range_val_buy;
                result_change = fixNumber(result_change, 2);

                var result_price = result_change / get_percent(pair_price);
                result_price = fixNumber(result_price, 6);

                $("#buy_amount_input").val(result_change);
                $("#buy_crypto_available").html(result_price);
            }

            var buy_amount = $("#buy_amount_input").val();
            var buy_amount_crypto = $("#buy_crypto_available").html();
            var buy_available = $("#buy_available").html();
            buy_available = fixNumber(buy_available, 8)

            if (buy_amount == "" || parseFloat(buy_amount) <= 0) {
                noti(getMessage("trading.enter.buy.amount"), "error");
            } else {
                noti(getMessage("trading.processing"), "info");
                $.ajax({
                    url: "../api/user/trading",
                    type: "POST",
                    contentType: "application/json",
                    data: JSON.stringify({
                        action: "CREATE_ORDER",
                        type: "BUY",
                        price: pair_price,
                        coin: symbol,
                        amount: parseFloat(buy_amount)
                    }),
                    success: function (response) {
                        switch (response) {
                            case "success": {
                                $("#orders_table").load("../api/user/trading?action=GET_OPEN_ORDERS");
                                noti(getMessage("trading.created.order.buy"), "success");
                                $("#buy_amount_input").val("");
                                $("#buy_crypto_available").html("0");
                                updateTradingBalance();
                                break;
                            }
                            case "trading_ban": {
                                errorPopup('TRADING');
                                break;
                            }
                            case "amount_error": {
                                noti(getMessage("trading.amount.not.corrected"), "error");
                                break;
                            }
                            case "no_balance": {
                                noti("Not enough balance", "error");
                                break;
                            }
                            case "already_exists": {
                                noti(getMessage("trading.order.already.exists"), "error");
                                break;
                            }
                            case "min_amount": {
                                noti(getMessage("trading.min.amount"), "error");
                                break;
                            }
                            default: {
                                noti(getMessage("user.api.error.null"), "error");
                                break;
                            }
                        }
                    }
                });
            }
        });

        $("#btn_sell").on("click", function () {
            var range_val_sell = $(".order__slider-sell-market").val();
            var available_usd = $("#sell_available2").html();
            available_usd = parseFloat(available_usd);

            if (available_usd == 0) {
                noti("You don't have enough balance", "info");
            } else {
                const sellAmount = $("#sell_amount_input").val();
                var result_change = sellAmount !== '' && parseFloat(sellAmount) > 0 ? parseFloat(sellAmount) : available_usd / 100 * range_val_sell;

                var result_price = result_change * get_percent(pair_price);
                result_price = fixNumber(result_price, 6);

                $("#sell_amount_input").val(fixNumber(result_change, 6));
                $("#sell_crypto_available").html(result_price);
            }

            var sell_amount = $("#sell_amount_input").val();
            var sell_available = $("#sell_available").html();
            var sell_fee = $("#sell_fee").html();
            sell_available_fee = sell_available - sell_fee;

            if (pair_price == 0) {
                noti(getMessage("user.api.error.null") || "Unable to load pair price", "error");
            } else {
                if (sell_amount == "" || parseFloat(sell_amount) <= 0) {
                    noti(getMessage("trading.enter.sell.amount"), "info");
                } else if (parseFloat(sell_amount) > parseFloat(sell_available)) {
                    noti(getMessage("trading.no.balance.available"), [sell_available, pair_one.toUpperCase()], "error");
                } else {
                    noti(getMessage("trading.processing"), "info");

                    $.ajax({
                        url: "../api/user/trading",
                        type: "POST",
                        contentType: "application/json",
                        data: JSON.stringify({
                            action: "CREATE_ORDER",
                            type: "SELL",
                            price: pair_price,
                            coin: symbol,
                            amount: parseFloat(sell_amount)
                        }),
                        success: function (response) {
                            switch (response) {
                                case "success": {
                                    $("#orders_table").load("../api/user/trading?action=GET_OPEN_ORDERS");
                                    noti(getMessage("trading.created.order.sell"), "success");
                                    updateTradingBalance();
                                    break;
                                }
                                case "trading_ban": {
                                    errorPopup('TRADING');
                                    break;
                                }
                                case "amount_error": {
                                    noti(getMessage("trading.amount.not.corrected"), "error");
                                    break;
                                }
                                case "no_balance": {
                                    noti("Not enough balance", "error");
                                    break;
                                }
                                case "already_exists": {
                                    noti(getMessage("trading.order.already.exists"), "error");
                                    break;
                                }
                                case "min_amount": {
                                    noti(getMessage("trading.min.amount"), "error");
                                    break;
                                }
                                default: {
                                    noti(getMessage("user.api.error.null"), "error");
                                    break;
                                }
                            }
                        }
                    });
                }
            }
        });

        if (isAuthorized) {
            setInterval(function () {
                $.ajax({
                url: "../api/user/trading",
                type: "POST",
                contentType: "application/json",
                data: JSON.stringify({
                    action: "CLOSE_OPEN_ORDERS"
                }),
                success: function (response) {
                    if (response === 'true') {
                        noti(getMessage("trading.currency.purchased"), "success");
                    }

                    $("#orders_table").load("../api/user/trading?action=GET_OPEN_ORDERS");
                    $("#orders_history").load("../api/user/trading?action=GET_HISTORY_ORDERS");

                    updateTradingBalance()
                }
                });
            }, 10000);
        }
        ///////////////////////////////-END-///////////////////////////////

        function randomNumber() {
            var random_number_2 = Math.floor((Math.random() * 7) + 1);
            var random_true = '';
            if (random_number_2 == 1) {
                random_true = '5';
            } else if (random_number_2 == 2) {
                random_true = '8';
            } else if (random_number_2 == 3) {
                random_true = '10';
            } else if (random_number_2 == 4) {
                random_true = '20';
            } else if (random_number_2 == 5) {
                random_true = '40';
            } else if (random_number_2 == 6) {
                random_true = '60';
            } else if (random_number_2 == 7) {
                random_true = '80';
            } else {
                random_true = '';
            }

            return random_true;
        }

        function formatPrice(price) {
            if (price > 100) {
                return parseFloat(price).toFixed(2);
            }
            if (price > 1 && price < 100) {
                return parseFloat(price).toFixed(4);
            }
            if (price <= 1 && price > 0.001) {
                return parseFloat(price).toFixed(5);
            }
            if (price < 0.001) {
                return parseFloat(price).toFixed(8);
            }
        }

        //start orderBook
        var asksI = 0;
        var bidsI = 0;
        var asks;
        var bids;
        var limit = 1000;

        async function updateOrderBook() {
            try {
                const json = await fetchMarketJson("depth", {
                    symbol: pairs_value,
                    limit: limit
                });
                if (!json || !Array.isArray(json.asks) || !Array.isArray(json.bids)) {
                    throw new Error("Unexpected market depth response");
                }

                asks = json.asks;
                bids = reverseArray(json.bids);

                if (limit === 1000) {
                    const initialRows = Math.min(30, asks.length, bids.length);
                    for (asksI = 0; asksI < initialRows; asksI++) {
                        addOrderItem(true, asks[asksI]);
                        addOrderItem(false, bids[asksI]);
                    }

                    bidsI = asksI;
                    limit = 300;
                }
            } catch (error) {
                console.error("Unable to update order book", error);
            }
        }

        function reverseArray(arr) {
            const result = [];
            for (let i = arr.length - 1; i >= 0; i--) {
                result.push(arr[i]);
            }
            return result;
        }

        await updateOrderBook();

        setInterval(async () => {
            if (Math.random() <= 0.5) {
                if (asks && asks.length > 0) {
                    if (asksI >= asks.length) {
                        asksI = 0;
                        bidsI = 0;
                        await updateOrderBook();
                    } else {
                        const val = asks[asksI];
                        addOrderItem(true, val, true);
                        asksI++;
                    }
                }
            } else {
                if (bids && bids.length > 0) {
                    if (bidsI >= bids.length) {
                        asksI = 0;
                        bidsI = 0;
                        await updateOrderBook();
                    } else {
                        const val = bids[bidsI];
                        addOrderItem(false, val, true);
                        bidsI++;
                    }
                }
            }
        }, 1000);

        function addOrderItem(isAsk, val, del) {
            const price = val[0];
            const amount = val[1];
            const amountUsdt = get_percent(parseFloat(price) * parseFloat(amount));

            const html = `
                        <div class="book__item ` + (isAsk ? "green_tr" : "red_tr") + `">
                            <div class="book__item-fill" style="width: ` + randomNumber() + `%;"></div>
                            <div class="book__item-price">
                                ` + formatPrice(get_percent(parseFloat(price))) + `
                            </div>
                            <div class="book__item-size">
                                ` + amount + `
                            </div>
                            <div class="book__item-sum">
                                ` + addCommas(amountUsdt.toFixed(2)) + `
                            </div>
                        </div>`;

            $("#order_" + (isAsk ? "sell" : "buy") + "_div").prepend(html);

            if (del) {
                $("#order_" + (isAsk ? "sell" : "buy") + "_div").children().last().remove();
            }
        }

        //recent orders
        fetchMarketJson("depth", {symbol: pairs_value, limit: 300})
            .then(json => {
                function shuffleArray(array) {
                    for (let i = array.length - 1; i > 0; i--) {
                        const j = Math.floor(Math.random() * (i + 1));
                        [array[i], array[j]] = [array[j], array[i]];
                    }
                }

                let orderArray = [];
                let bids = json.bids;
                let asks = json.asks;
                shuffleArray(bids);
                shuffleArray(asks);
                for (let i = 0; i < Math.min(50, bids.length); i++) {
                    orderArray.push([
                        get_percent(parseFloat(bids[i][0])),
                        bids[i][1],
                        "false"
                    ]);
                }
                for (let i = 0; i < Math.min(50, asks.length); i++) {
                    orderArray.push([
                        get_percent(parseFloat(asks[i][0])),
                        asks[i][1],
                        "true"
                    ]);
                }
                orderArray.sort(() => Math.random() - 0.5);
                let orderBook = new Map();
                for (let i = 1; i <= 100; i++) {
                    orderBook.set(String(i), orderArray[i - 1]);
                }
                var json_price = JSON.parse(JSON.stringify(Object.fromEntries(orderBook), null, 2));
                var json_count = 1;
                var recent_tr_block_id = 21; //start 6
                var recent_new_tr_block_id = 47; // start 7

                var recent_all_block = '';

                for (var iii = 0; iii < 20; iii++) {
                    var json_live_price = parseFloat(json_price[json_count][0]);
                    var json_live_amount = parseFloat(json_price[json_count][1]);
                    var json_live_amount_fix = json_live_amount.toFixed(4);
                    if (json_live_amount > 1) {
                        json_live_amount_fix = json_live_amount.toFixed(2);
                    } else {
                        json_live_amount_fix = json_live_amount.toFixed(6);
                    }

                    var json_live_m = json_price[json_count][2];
                    json_count = json_count + 1;

                    if (json_count > 99) {
                        json_count = 1;
                    }

                    //now time
                    //now time
                    var dt = new Date();
                    var now = dt;
                    var this_month = dt.getMonth() + 1;

                    const time = `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')} ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

                    var recent_number = Math.floor((Math.random() * 2) + 1);

                    if (json_live_m == 'true') {
                        recent_status = 'buy';
                    } else {
                        recent_status = 'sell';
                    }

                    function random_number() {
                        // Random Number Red
                        var random_number_2 = Math.floor((Math.random() * 7) + 1);
                        var random_true = '';
                        if (random_number_2 == 1) {
                            random_true = '5';
                        } else if (random_number_2 == 2) {
                            random_true = '8';
                        } else if (random_number_2 == 3) {
                            random_true = '10';
                        } else if (random_number_2 == 4) {
                            random_true = '20';
                        } else if (random_number_2 == 5) {
                            random_true = '40';
                        } else if (random_number_2 == 6) {
                            random_true = '60';
                        } else if (random_number_2 == 7) {
                            random_true = '80';
                        } else {
                            random_true = '';
                        }

                        return random_true;
                    }

                    // recent trade
                    var live_json_form = json_live_price;
                    if (live_json_form > 10) {
                        live_json_form = live_json_form.toFixed(2);
                    } else if (live_json_form > 0.1) {
                        live_json_form = live_json_form.toFixed(4);
                    } else {
                        live_json_form = live_json_form.toFixed(6);
                    }

                    // recent_all_block = recent_all_block + `<div class="trades__item ` + recent_status + `" id="recent_tr_` + recent_new_tr_block_id + `">
                    //                                 <div class="trades__item-price">
                    //                                     ` + addCommas(live_json_form) + `
                    //                                 </div>
                    //                                 <div class="trades__item-size">
                    //                                     ` + json_live_amount_fix + `
                    //                                 </div>
                    //                                 <div class="trades__item-time">
                    //                                     ` + time + `
                    //                                 </div>
                    //                             </div>`;
                    recent_all_block = recent_all_block + `<tr class="trades__item `+recent_status+`" id="recent_tr_`+recent_new_tr_block_id+`">
                            <td class="trades__item-price">` + addCommas(live_json_form) + `</td>
                            <td class="trades__item-size">` + json_live_amount_fix + `</td>
                            <td class="trades__item-time">` + time + `</td>
                          </tr>`;

                    var remove_recent_id = recent_new_tr_block_id - recent_tr_block_id;
                    $("#recent_tr_" + remove_recent_id).remove();
                    recent_new_tr_block_id = recent_new_tr_block_id + 1;

                    if (iii == 19) {
                        $("#recent_orders").prepend(recent_all_block);
                    }
                }

                function doSomething() {
                    var json_live_price = parseFloat(json_price[json_count][0]);
                    var json_live_amount = parseFloat(json_price[json_count][1]);
                    var json_live_amount_fix = json_live_amount.toFixed(4);
                    if (json_live_amount > 1) {
                        json_live_amount_fix = json_live_amount.toFixed(2);
                    } else {
                        json_live_amount_fix = json_live_amount.toFixed(6);
                    }
                    var json_live_m = json_price[json_count][2];
                    json_count = json_count + 1;

                    if (json_count > 99) {
                        json_count = 1;
                    }

                    //now time
                    var dt = new Date();
                    var now = dt;
                    var this_month = dt.getMonth() + 1;

                    const time = `${now.getDate().toString().padStart(2, '0')}/${(now.getMonth() + 1).toString().padStart(2, '0')} ${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;

                    var recent_number = Math.floor((Math.random() * 2) + 1);

                    if (json_live_m == 'true') {
                        recent_status = 'buy';
                    } else {
                        recent_status = 'sell';
                    }

                    function random_number() {
                        // Random Number Red
                        var random_number_2 = Math.floor((Math.random() * 7) + 1);
                        var random_true = '';
                        if (random_number_2 == 1) {
                            random_true = '5';
                        } else if (random_number_2 == 2) {
                            random_true = '8';
                        } else if (random_number_2 == 3) {
                            random_true = '10';
                        } else if (random_number_2 == 4) {
                            random_true = '20';
                        } else if (random_number_2 == 5) {
                            random_true = '40';
                        } else if (random_number_2 == 6) {
                            random_true = '60';
                        } else if (random_number_2 == 7) {
                            random_true = '80';
                        } else {
                            random_true = '';
                        }

                        return random_true;
                    }

                    var new_live_json_form = json_live_price;
                    if (new_live_json_form > 10) {
                        new_live_json_form = new_live_json_form.toFixed(2);
                    } else if (new_live_json_form > 0.1) {
                        new_live_json_form = new_live_json_form.toFixed(4);
                    } else {
                        new_live_json_form = new_live_json_form.toFixed(6);
                    }

                    // recent trade
                    // $("#recent_orders").prepend(`<div class="trades__item ` + recent_status + `" id="recent_tr_` + recent_new_tr_block_id + `">
                    //                     <div class="trades__item-price">
                    //                         ` + addCommas(new_live_json_form) + `
                    //                     </div>
                    //                     <div class="trades__item-size">
                    //                         ` + json_live_amount_fix + `
                    //                     </div>
                    //                     <div class="trades__item-time">
                    //                         ` + time + `
                    //                     </div>
                    //                 </div>`);
                    $("#recent_orders").prepend(`<tr class="trades__item `+recent_status+`" id="recent_tr_`+recent_new_tr_block_id+`">
                            <td class="trades__item-price">` + addCommas(new_live_json_form) + `</td>
                            <td class="trades__item-size">` + json_live_amount_fix + `</td>
                            <td class="trades__item-time">` + time + `</td>
                          </tr>`);

                    var remove_recent_id = recent_new_tr_block_id - recent_tr_block_id;
                    $("#recent_tr_" + remove_recent_id).remove();
                    recent_new_tr_block_id = recent_new_tr_block_id + 1;
                }

                var i1;
                var rand = 300;

                function randomize() {
                    doSomething();
                    rand = Math.round(Math.random() * (3000 - 500)) + 500;
                    clearInterval(i1);
                    i1 = setInterval(randomize, rand);
                }

                i1 = setInterval(randomize, rand);
            })
            .catch(error => {
                console.error("Unable to load recent market trades", error);
            });

        if (sign_in == 'true') {
            setInterval(function () {
                updateTradingBalance();
            }, 3000);
        }
    });

    var buyBy = "none";
    var sellBy = "none";

    $(".order__slider-buy-market").on("change", function (e) {
        buyBy = "slider";
        updateBuyAvailable(true);
    });

    $(".order__slider-sell-market").on("change", function (e) {
        sellBy = "slider";
        updateSellAvailable(true);
    });

    function updateBuyAvailable(withNoti) {
        if (buyBy === "none") {
            return;
        }
        if (buyBy === "input") {
            var buy_amount = $("#buy_amount_input").val();

            if (buy_amount == "") {
                $("#buy_crypto_available").html("0");
            } else {
                var result_price = parseFloat(buy_amount);
                result_price = fixNumber(result_price, 8)

                var total_usdt = result_price / pair_price;

                $("#buy_crypto_available").html(fixNumber(total_usdt, 6));
            }
            return;
        }
        var range_val_buy = $(".order__slider-buy-market").val();
        var available_usd = $("#buy_available2").html();
        available_usd = parseFloat(available_usd);

        if (withNoti && available_usd == 0) {
            noti(getMessage("trading.no.balance"), "error");
        } else {
            var result_change = available_usd / 100 * range_val_buy;
            result_change = fixNumber(result_change, 2);

            var result_price = result_change / pair_price;
            result_price = fixNumber(result_price, 6);

            $("#buy_amount_input").val(result_change);
            $("#buy_crypto_available").html(result_price);
        }
    }

    function updateSellAvailable(withNoti) {
        if (sellBy === "none") {
            return;
        }
        if (sellBy === "input") {
            var sell_amount = $("#sell_amount_input").val();
            var result_price = sell_amount * pair_price;
            result_price = fixNumber(result_price, 2);

            $("#sell_crypto_available").html(result_price);
            return;
        }
        var range_val_sell = $(".order__slider-sell-market").val();
        var available_usd = $("#sell_available2").html();
        available_usd = parseFloat(available_usd);

        if (withNoti && available_usd == 0) {
            noti(getMessage("trading.no.balance"), "error");
        } else {
            var result_change = available_usd / 100 * range_val_sell;

            var result_price = result_change * pair_price;
            result_price = fixNumber(result_price, 6);

            $("#sell_amount_input").val(fixNumber(result_change, 6));
            $("#sell_crypto_available").html(result_price);
        }
    }

    //start limit orders

    // ---------------- Sell and Buy buttons -----------------------//
    $("#btn_limit_buy").on("click", function () {
        var price = $("#limit_buy_price").val();
        var amount = $("#limit_buy_amount").val();
        if (price === '' || amount === '' || parseFloat(price) <= 0 || parseFloat(amount) <= 0) {
            noti(getMessage("trading.price.not.corrected"), 'warning');
            return;
        }

        noti("Processing..", "info");
        $.ajax({
            url: "../api/user/trading",
            type: "POST",
            contentType: "application/json",
            data: JSON.stringify({
                action: "CREATE_LIMIT_ORDER",
                type: "BUY",
                price: parseFloat(price),
                amount: parseFloat(amount),
                coin: symbol
            }),
            success: function (response) {
                switch (response) {
                    case "success": {
                        $("#orders_table").load("../api/user/trading?action=GET_OPEN_ORDERS");
                        noti(getMessage("trading.limit.order.created"), "success");
                        $("#limit_buy_amount").val('');
                        $("#limit_buy_total").val('');
                        updateTradingBalance();
                        break;
                    }
                    case "trading_ban": {
                        errorPopup('TRADING');
                        break;
                    }
                    case "amount_error": {
                        noti(getMessage("trading.amount.not.corrected"), "error");
                        break;
                    }
                    case "no_balance": {
                        noti("Not enough balance", "error");
                        break;
                    }
                    case "already_exists": {
                        noti(getMessage("trading.limit.order.already.exists"), "error");
                        break;
                    }
                    case "min_amount": {
                        noti(getMessage("trading.min.amount"), "error");
                        break;
                    }
                    default: {
                        noti(getMessage("user.api.error.null"), "error");
                        break;
                    }
                }
            }
        });
    });

    $("#btn_limit_sell").on("click", function () {
        var price = $("#limit_sell_price").val();
        var amount = $("#limit_sell_amount").val();
        if (price === '' || amount === '' || parseFloat(price) <= 0 || parseFloat(amount) <= 0) {
            noti('Price or amount not corrected', 'warning');
            return;
        }

        noti("Processing..", "info");
        $.ajax({
            url: "../api/user/trading",
            type: "POST",
            contentType: "application/json",
            data: JSON.stringify({
                action: "CREATE_LIMIT_ORDER",
                type: "SELL",
                price: parseFloat(price),
                amount: parseFloat(amount),
                coin: symbol
            }),
            success: function (response) {
                switch (response) {
                    case "success": {
                        $("#orders_table").load("../api/user/trading?action=GET_OPEN_ORDERS");
                        noti("Limit order successfully created to sell currency", "success");
                        $("#limit_sell_amount").val('');
                        $("#limit_sell_total").val('');
                        updateTradingBalance();
                        break;
                    }
                    case "trading_ban": {
                        errorPopup('TRADING');
                        break;
                    }
                    case "amount_error": {
                        noti(getMessage("trading.amount.not.corrected"), "error");
                        break;
                    }
                    case "no_balance": {
                        noti("Not enough balance", "error");
                        break;
                    }
                    case "already_exists": {
                        noti(getMessage("trading.limit.order.already.exists"), "error");
                        break;
                    }
                    case "min_amount": {
                        noti(getMessage("trading.min.amount"), "error");
                        break;
                    }
                    default: {
                        noti(getMessage("user.api.error.null"), "error");
                        break;
                    }
                }
            }
        });
    });


    let limitBuyBy = 'none';
    let limitSellBy = 'none';

    $("#limit_buy_price").on('input', () => {
        limitBuyBy = "input";
        updateLimitBuyAvailable(true);
    });

    $("#limit_buy_amount").on('input', () => {
        var price = $("#limit_buy_price").val();
        if (price === '' || price <= 0) {
            noti(getMessage("trading.must.specify.price"), 'error');
            return;
        }
        limitBuyBy = "input";
        updateLimitBuyAvailable(true);
    });

    $("#limit_sell_price").on('input', () => {
        limitSellBy = "input";
        updateLimitSellAvailable(true);
    });

    $("#limit_sell_amount").on('input', () => {
        var price = $("#limit_sell_price").val();
        if (price === '' || price <= 0) {
            noti(getMessage("trading.must.specify.price"), 'error');
            return;
        }
        limitSellBy = "input";
        updateLimitSellAvailable(true);
    });

    $(".order__slider-buy-limit").on("change", function (e) {
        var price = $("#limit_buy_price").val();
        if (price === '' || price <= 0) {
            noti(getMessage("trading.must.specify.price"), 'error');
            return;
        }
        limitBuyBy = "slider";
        updateLimitBuyAvailable(true);
    });

    $(".order__slider-sell-limit").on("change", function (e) {
        var price = $("#limit_sell_price").val();
        if (price === '' || price <= 0) {
            noti(getMessage("trading.must.specify.price"), 'error');
            return;
        }
        limitSellBy = "slider";
        updateLimitSellAvailable(true);
    });

    function updateLimitBuyAvailable(withNoti) {
        if (limitBuyBy === "none") {
            return;
        }
        var price = $("#limit_buy_price").val();
        if (limitBuyBy === "input") {
            var size = $("#limit_buy_amount").val();

            var total = fixNumber(price * size, 6);

            $("#limit_buy_total").val(total);
            return;
        }

        var range_val_buy = $(".order__slider-buy-limit").val();
        var available_usd = $("#buy_available2").html();
        available_usd = parseFloat(available_usd);

        if (withNoti && available_usd == 0) {
            noti(getMessage("trading.no.balance"), "error");
        } else {
            var result_change = available_usd / 100 * range_val_buy;
            result_change = fixNumber(result_change, 2);

            var result_price = result_change / price;
            result_price = fixNumber(result_price, 6);

            $("#limit_buy_amount").val(result_price);
            $("#limit_buy_total").val(result_change);
        }
    }

    function updateLimitSellAvailable(withNoti) {
        if (limitSellBy === "none") {
            return;
        }
        var price = $("#limit_sell_price").val();
        if (limitSellBy === "input") {
            var size = $("#limit_sell_amount").val();

            var total = fixNumber(price * size, 6);

            $("#limit_sell_total").val(total);
            return;
        }

        var range_val_sell = $(".order__slider-sell-limit").val();
        var available_usd = $("#sell_available2").html();
        available_usd = parseFloat(available_usd);

        if (withNoti && available_usd == 0) {
            noti(getMessage("trading.no.balance"), "error");
        } else {
            var result_change = available_usd / 100 * range_val_sell;

            var result_price = result_change * price;
            result_price = fixNumber(result_price, 8);

            $("#limit_sell_amount").val(result_change);
            $("#limit_sell_total").val(result_price);
        }
    }

    function candleToVolume(d) {
        if (parseFloat(d['open']) < parseFloat(d['close'])) {
            clr = '#04B50050'; //green
        } else {
            clr = '#FF330050'; // red
        }
        time = d['time'];
        return {time, value: parseFloat(d['volume']), color: clr}
    }
    //end limit orders
}
