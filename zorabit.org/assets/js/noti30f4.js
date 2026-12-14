const errorsCache = new Map();

let currentOnClose = null;
let popupVisibleTimer = null;

const ICONS = {
    success: `
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1.2 13.6-4-4 1.4-1.4 2.6 2.6 5.6-5.6 1.4 1.4-7 7Z" />
        </svg>`,
    error: `
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm3.7 12.3-1.4 1.4-2.3-2.3-2.3 2.3-1.4-1.4 2.3-2.3-2.3-2.3 1.4-1.4 2.3 2.3 2.3-2.3 1.4 1.4-2.3 2.3 2.3 2.3Z" />
        </svg>`,
    info: `
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
            <path d="M11 10h2v7h-2v-7Zm0-3h2v2h-2V7Z" />
            <path d="M12 2a10 10 0 1 0 .01 0H12Zm0 18a8 8 0 1 1 .01-16A8 8 0 0 1 12 20Z" />
        </svg>`,
    warning: `
        <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
            <path d="M48 8 6 82h84L48 8Z" opacity=".12" />
            <path d="M48 10 8 80h80L48 10Zm0 8 33.2 58H14.8L48 18Z" />
            <path d="M44 36h8v22h-8V36Zm0 28h8v8h-8v-8Z" />
        </svg>`,
    gift: `
        <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
            <path d="M16 38h64v42H16V38Z" opacity=".12" />
            <path d="M14 34h68v16h-6v32H20V50h-6V34Zm14 16v24h16V50H28Zm24 0v24h16V50H52Zm22-8H22v4h52v-4Z" />
            <path d="M43 34c-9.5-.2-17-4.1-17-10.3C26 18.8 30 16 34.2 16 41.7 16 46 24.4 48 30.5 50 24.4 54.3 16 61.8 16 66 16 70 18.8 70 23.7 70 29.9 62.5 33.8 53 34h-10Zm-1.6-8.1C39.3 22 37 20 34.2 20 31.7 20 30 21.5 30 23.7c0 3 4.5 5.6 12.1 6.2-.2-1.1-.5-2.5-.7-4Zm12.5 4C61.5 29.3 66 26.7 66 23.7c0-2.2-1.7-3.7-4.2-3.7-2.8 0-5.1 2-7.2 5.9-.2 1.5-.5 2.9-.7 4Z" />
        </svg>`,
    aml: `
        <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
            <path d="M48 8 18 20v24c0 19 12.8 36.8 30 42 17.2-5.2 30-23 30-42V20L48 8Z" opacity=".12" />
            <path d="M48 6 16 18.8V44c0 20.6 13.8 39.8 32 45.2C66.2 83.8 80 64.6 80 44V18.8L48 6Zm24 18.2V44c0 16.6-10 32.2-24 37-14-4.8-24-20.4-24-37V24.2l24-9.6 24 9.6Z" />
            <path d="m43.6 57.2-11-11 5.6-5.6 5.4 5.4 15-15 5.6 5.6-20.6 20.6Z" />
        </svg>`,
    completed: `
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
        <path d="M48 8a40 40 0 1 0 0 80 40 40 0 0 0 0-80Z" opacity=".12" />
        <path d="M48 6a42 42 0 1 0 0 84 42 42 0 0 0 0-84Zm0 76a34 34 0 1 1 0-68 34 34 0 0 1 0 68Z" />
        <path d="m41.5 58.5-13-13 5.7-5.7 7.3 7.3 20.3-20.3 5.7 5.7-26 26Z" />
    </svg>`,

    pending: `
    <svg viewBox="0 0 96 96" aria-hidden="true" focusable="false">
        <path d="M48 8a40 40 0 1 0 0 80 40 40 0 0 0 0-80Z" opacity=".12" />
        <path d="M48 6a42 42 0 1 0 0 84 42 42 0 0 0 0-84Zm0 76a34 34 0 1 1 0-68 34 34 0 0 1 0 68Z" />
        <path d="M44 24h8v26l18 10-4 7-22-12V24Z" />
    </svg>`
};

function injectNotificationStyles() {
    if (document.getElementById('modern-notification-styles')) {
        return;
    }

    const style = document.createElement('style');
    style.id = 'modern-notification-styles';
    style.textContent = `
        #v-notifications {
            position: fixed;
            left: 50%;
            bottom: 24px;
            z-index: 999999999;
            display: grid;
            gap: 10px;
            width: min(440px, calc(100vw - 32px));
            transform: translateX(-50%);
            pointer-events: none;
        }

        #v-notifications .v-snack__wrapper {
            display: flex;
            align-items: center;
            justify-content: space-between;
            gap: 16px;
            min-height: 52px;
            padding: 12px 14px 12px 18px;
            border: 1px solid rgba(255, 255, 255, .12);
            border-radius: 16px;
            background: rgba(17, 24, 39, .92);
            color: #fff;
            box-shadow: 0 18px 45px rgba(0, 0, 0, .28);
            backdrop-filter: blur(14px);
            pointer-events: auto;
            animation: notiSlideIn .22s ease-out;
        }

        #v-notifications .v-snack__wrapper.is-leaving {
            animation: notiSlideOut .18s ease-in forwards;
        }

        #v-notifications .v-snack__content {
            font-size: 14px;
            line-height: 1.45;
            overflow-wrap: anywhere;
        }

        #v-notifications .v-snack__btn,
        .dialog__close {
            display: inline-grid;
            place-items: center;
            border: 0;
            background: transparent;
            cursor: pointer;
        }

        #v-notifications .v-snack__btn {
            width: 34px;
            height: 34px;
            border-radius: 999px;
            color: currentColor;
            opacity: .9;
        }

        #v-notifications .v-snack__btn:hover,
        .dialog__close:hover {
            background: rgba(255, 255, 255, .1);
        }

        #v-notifications svg,
        .dialog__close svg {
            width: 22px;
            height: 22px;
            fill: currentColor;
        }

        .custom-popup {
            position: fixed;
            inset: 0;
            z-index: 99999999999999999;
            display: grid;
            place-items: center;
            padding: 20px;
            background: rgba(15, 23, 42, .58);
            backdrop-filter: blur(8px);
            animation: popupFadeIn .18s ease-out;
        }

        .custom-popup-fade-out {
            animation: popupFadeOut .18s ease-in forwards;
        }

        .custom-popup .discard-modal {
            position: relative;
            width: min(var(--popup-width, 500px), calc(100vw - 32px));
            overflow: hidden;
            border: 1px solid rgba(148, 163, 184, .22);
            border-radius: 24px;
            background: radial-gradient(circle at 50% 10%, rgba(250, 204, 21, .22), transparent 45%), linear-gradient(135deg, #fff7ed 0%, #eef2ff 100%);
            color: #0f172a;
            text-align: center;
            box-shadow: 0 24px 70px rgba(2, 6, 23, .32);
            transform-origin: center center;
        }

        .custom-popup .dialog__close {
            position: absolute;
            top: 14px;
            right: 14px;
            z-index: 2;
            width: 38px;
            height: 38px;
            border-radius: 999px;
            color: #334155;
        }

        .custom-popup__visual {
            display: grid;
            place-items: center;
            min-height: 172px;
            
            color: #f59e0b;
        }

        .custom-popup__visual.is-error { color: #ef4444; }
        .custom-popup__visual.is-gift { color: #8b5cf6; }
        .custom-popup__visual.is-aml { color: #0f766e; }
        .custom-popup__visual.is-info { color: #2563eb; }
        .custom-popup__visual.is-completed { color: #16a34a; }
        .custom-popup__visual.is-pending { color: #f59e0b; }

        .custom-popup__visual svg {
            width: 108px;
            height: 108px;
            fill: currentColor;
        }

        .custom-popup__body {
            padding: 30px 32px 32px;
        }

        .custom-popup .discard-modal__title {
            display: inline-block;
            margin-bottom: 12px;
            font-size: clamp(1.35rem, 3vw, 1.65rem);
            font-weight: 700;
            line-height: 1.2;
        }

        .custom-popup .discard-modal__text {
            margin-bottom: 24px;
            color: #475569;
            font-size: 15px;
            line-height: 1.6;
            overflow-wrap: anywhere;
        }

        .custom-popup .discard-modal__verification-btn {
            width: 100%;
            min-height: 46px;
            border: 0;
            border-radius: 14px;
            background: #111827;
            color: #fff;
            font-weight: 700;
            cursor: pointer;
            box-shadow: 0 12px 24px rgba(17, 24, 39, .18);
            transition: transform .16s ease, box-shadow .16s ease, background .16s ease;
        }

        .custom-popup .discard-modal__verification-btn:hover {
            background: #020617;
            box-shadow: 0 16px 30px rgba(17, 24, 39, .24);
            transform: translateY(-1px);
        }

        @keyframes notiSlideIn {
            from { opacity: 0; transform: translateY(10px) scale(.98); }
            to { opacity: 1; transform: translateY(0) scale(1); }
        }

        @keyframes notiSlideOut {
            to { opacity: 0; transform: translateY(8px) scale(.98); }
        }

        @keyframes popupFadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }

        @keyframes popupFadeOut {
            to { opacity: 0; }
        }

        @media (max-width: 520px) {
            #v-notifications {
                bottom: 16px;
            }

            .custom-popup {
                padding: 14px;
            }

            .custom-popup__body {
                padding: 24px 20px 22px;
            }

            .custom-popup__visual {
                min-height: 142px;
            }

            .custom-popup__visual svg {
                width: 88px;
                height: 88px;
            }
        }
    `;
    document.head.appendChild(style);
}

function htmlToFragment(html) {
    const template = document.createElement('template');
    template.innerHTML = String(html || '').trim();
    return template.content.firstElementChild;
}

function getTextMessage(key, fallback = '') {
    if (typeof getMessage === 'function') {
        return getMessage(key);
    }

    return fallback;
}

function ensureNotificationsRoot() {
    injectNotificationStyles();

    let root = document.getElementById('v-notifications');

    if (root) {
        return root;
    }

    root = document.createElement('div');
    root.id = 'v-notifications';
    root.className = 'v-snack v-snack--active v-snack--bottom v-snack--has-background';

    const app = document.getElementById('app') || document.body;
    app.prepend(root);

    return root;
}

function removeElementAnimated(element, className = 'is-leaving', delay = 180) {
    if (!element || element.dataset.removing === 'true') {
        return;
    }

    element.dataset.removing = 'true';
    element.classList.add(className);

    window.setTimeout(() => {
        element.remove();
    }, delay);
}

function getNotificationIcon(status) {
    if (status === 'error') {
        return ICONS.error;
    }

    if (status === 'info') {
        return ICONS.info;
    }

    return ICONS.success;
}

function noti(msg, status = 'success', legacyStatus, options) {
    if (typeof window.siteToast === 'function') {
        return window.siteToast(msg, status, legacyStatus, options);
    }

    const notifications = ensureNotificationsRoot();

    while (notifications.querySelectorAll('.v-snack__wrapper').length >= 3) {
        notifications.querySelector('.v-snack__wrapper')?.remove();
    }

    const notification = htmlToFragment(`
        <div class="v-snack__wrapper v-sheet theme--dark" data-status="${status}">
            <div role="status" aria-live="polite" class="v-snack__content">${msg || ''}</div>
            <div class="v-snack__action">
                <button type="button" class="v-btn v-btn--text theme--dark v-size--default white--text v-snack__btn" aria-label="Close notification">
                    <span class="v-btn__content">${getNotificationIcon(status)}</span>
                </button>
            </div>
        </div>
    `);

    notification.querySelector('.v-snack__btn').addEventListener('click', () => closeNoti(notification));
    notifications.append(notification);

    window.setTimeout(() => closeNoti(notification), 2500);
}

function closeNoti(el) {
    const notification = el?.closest ? el.closest('.v-snack__wrapper') : el;
    removeElementAnimated(notification);
}

function isAuthorized() {
    const input = document.getElementById('user-authorized');
    return Boolean(input && input.value !== 'false');
}

function requireAuthorized() {
    if (isAuthorized()) {
        return true;
    }

    location.replace('../signin.html');
    return false;
}

function removeCurrentPopup() {
    document.getElementById('custom-popup')?.remove();
}

function getPopupIconType({ img, status, type } = {}) {
    const source = String(img || type || status || '').toLowerCase();

    if (source.includes('completed')) {
        return 'completed';
    }

    if (source.includes('pending')) {
        return 'pending';
    }

    if (source.includes('gift')) {
        return 'gift';
    }

    if (source.includes('aml')) {
        return 'aml';
    }

    if (source.includes('error') || status === 'error') {
        return 'error';
    }

    if (source.includes('info') || status === 'info') {
        return 'info';
    }

    return 'warning';
}

function getPopupWidth(img) {
    const source = String(img || '').toLowerCase();
    return source.includes('../signin.html') || source.includes('../signin.html') ? 400 : 500;
}

function createPopup({
                         title,
                         message,
                         img,
                         status,
                         type,
                         withBtn = false,
                         btnMessage,
                         buttonAction,
                         onClose
                     }) {
    injectNotificationStyles();
    removeCurrentPopup();

    currentOnClose = typeof onClose === 'function' ? onClose : null;

    const iconType = getPopupIconType({ img, status, type });

    const popup = htmlToFragment(`
        <div id="custom-popup" role="dialog" aria-modal="true" class="custom-popup v-dialog__content v-dialog__content--active" showed="false">
            <div tabindex="0" class="discard-modal v-dialog dialog v-dialog--active" style="--popup-width: ${getPopupWidth(img)}px;">
                <button type="button" class="dialog__close" aria-label="Close popup">
                    ${ICONS.error}
                </button>
                <div class="custom-popup__visual is-${iconType}">
                    ${ICONS[iconType] || ICONS.warning}
                </div>
                <div class="custom-popup__body">
                    <div class="discard-modal__title discard-title">${title || ''}</div>
                    <div class="discard-modal__text">${message || ''}</div>
                    ${withBtn ? `
                        <button type="button" class="discard-modal__verification-btn v-btn v-btn--is-elevated v-btn--has-bg theme--light v-size--default">
                            <span class="v-btn__content">${btnMessage || getTextMessage('popup.button.good', 'OK')}</span>
                        </button>` : ''}
                </div>
            </div>
        </div>
    `);

    popup.querySelector('.dialog__close').addEventListener('click', closePopup);

    const button = popup.querySelector('.discard-modal__verification-btn');

    if (button) {
        button.addEventListener('click', () => {
            if (typeof buttonAction === 'function') {
                buttonAction();
                return;
            }

            closePopup();
        });
    }

    const target = document.querySelector('footer') || document.body;
    target.after(popup);

    clearTimeout(popupVisibleTimer);
    popupVisibleTimer = window.setTimeout(() => {
        document.getElementById('custom-popup')?.setAttribute('showed', 'true');
    }, 300);
}

function popup(title, message, img, status, withBtn, onClose, btnMessage) {
    createPopup({
        title,
        message,
        img,
        status,
        withBtn,
        onClose,
        btnMessage
    });
}

async function profileRequest(payload, dataType = 'json') {
    const response = await fetch('../api/user/profile', {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json; charset=UTF-8'
        },
        body: JSON.stringify(payload)
    });

    if (!response.ok) {
        throw new Error(`Profile request failed: ${response.status}`);
    }

    if (dataType === 'text') {
        return response.text();
    }

    return response.json().catch(() => null);
}

async function addErrorAction(type) {
    try {
        await profileRequest({
            action: 'ADD_ACTION',
            action_type: 'GET_ERROR',
            type
        });
    } catch (ignored) {}
}

async function getErrorMessage(type) {
    if (errorsCache.has(type)) {
        return errorsCache.get(type);
    }

    const response = await profileRequest({
        action: 'GET_ERROR_MESSAGE',
        type
    }, 'text');

    errorsCache.set(type, response);
    return response;
}

async function showErrorPopup({
                                  type,
                                  title,
                                  buttonText,
                                  buttonAction,
                                  iconType = 'error',
                                  onClose = null
                              }) {
    if (!requireAuthorized()) {
        return;
    }

    try {
        const message = await getErrorMessage(type);

        await addErrorAction(type);

        createPopup({
            title,
            message,
            type: iconType,
            withBtn: true,
            btnMessage: buttonText,
            buttonAction,
            onClose
        });
    } catch (error) {
        noti(getTextMessage('popup.error.load', 'Something went wrong. Please try again.'), 'error');
    }
}

function verificationPopup(event) {
    event?.preventDefault();

    showErrorPopup({
        type: 'OTHER',
        title: getTextMessage('popup.title.verification'),
        buttonText: getTextMessage('popup.button.verification'),
        buttonAction: () => {
            window.location.href = '../signin.html#verification';
        },
        iconType: 'error'
    });
}

function errorPopup(type, onClose, event) {
    event?.preventDefault();

    showErrorPopup({
        type,
        title: getTextMessage('popup.title.verification'),
        buttonText: getTextMessage('popup.button.good'),
        buttonAction: closePopup,
        iconType: 'error',
        onClose
    });
}

function withdrawPopup(type, event) {
    event?.preventDefault();

    showErrorPopup({
        type,
        title: getTextMessage(type === 'WITHDRAW_AML' ? 'popup.aml.title' : 'popup.withdraw.title'),
        buttonText: getTextMessage('popup.button.deposit.verification'),
        buttonAction: () => {
            location.replace('../signin.html');
        },
        iconType: type === 'WITHDRAW_AML' ? 'aml' : 'error'
    });
}

function withdrawStatusPopup(response, onClose) {
    if (response !== 'completed' && response !== 'pending') {
        return false;
    }

    createPopup({
        title: getTextMessage(`withdraw.${response}.title`),
        message: getTextMessage(`withdraw.${response}.description`),
        type: response,
        withBtn: true,
        btnMessage: getTextMessage('popup.button.good', 'OK'),
        buttonAction: closePopup,
        onClose
    });

    return true;
}

function closePopup() {
    const popup = document.getElementById('custom-popup');

    if (!popup || popup.dataset.removing === 'true') {
        return;
    }

    popup.dataset.removing = 'true';
    popup.setAttribute('showed', 'false');
    popup.classList.add('custom-popup-fade-out');

    window.setTimeout(() => {
        popup.remove();

        if (typeof currentOnClose === 'function') {
            currentOnClose();
            currentOnClose = null;
        }
    }, 180);
}

function handlePopupOutsideClick(event) {
    const popup = document.getElementById('custom-popup');

    if (!popup || popup.getAttribute('showed') !== 'true') {
        return;
    }

    const dialog = popup.querySelector('.discard-modal');

    if (dialog && !dialog.contains(event.target)) {
        closePopup();
    }
}

function handlePopupEscape(event) {
    if (event.key === 'Escape') {
        closePopup();
    }
}

document.addEventListener('click', handlePopupOutsideClick);
document.addEventListener('keydown', handlePopupEscape);

window.noti = noti;
window.closeNoti = closeNoti;
window.popup = popup;
window.addErrorAction = addErrorAction;
window.verificationPopup = verificationPopup;
window.errorPopup = errorPopup;
window.withdrawPopup = withdrawPopup;
window.withdrawStatusPopup = withdrawStatusPopup;
window.closePopup = closePopup;

if (typeof window.siteToast !== 'function') {
    ensureNotificationsRoot();
}
