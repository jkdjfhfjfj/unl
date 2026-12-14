// /assets/js/support-chat.js

(function () {
    const SUPPORT_CONFIG = {
        messagesUrl: "../api/user/support/get",
        sendUrl: "../api/user/support/send",
        profileUpdatesUrl: "../api/user/profile",
        signinUrl: "../signin",
        updateInterval: 10000,
        maxImageSize: 10000000,
        maxMessageLength: 2000
    };

    const SUPPORT_ICONS = {
        attach: `
            <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" focusable="false" viewBox="0 0 16 16">
                <path fill="none" stroke="currentColor" stroke-linecap="round" d="M9.5 4v7.7c0 .8-.7 1.5-1.5 1.5s-1.5-.7-1.5-1.5V3C6.5 1.6 7.6.5 9 .5s2.5 1.1 2.5 2.5v9c0 1.9-1.6 3.5-3.5 3.5S4.5 13.9 4.5 12V4"></path>
            </svg>
        `,
        delete: `
            <svg width="22" height="22" viewBox="0 0 16 18" fill="none" xmlns="http://www.w3.org/2000/svg">
                <path d="M13.4671 3.78564L12.9989 11.7644C12.8793 13.8029 12.8194 14.8222 12.3344 15.555C12.0945 15.9173 11.7857 16.2231 11.4277 16.4529C10.7034 16.9177 9.73391 16.9177 7.79497 16.9177C5.85348 16.9177 4.88273 16.9177 4.15796 16.452C3.79964 16.2218 3.49076 15.9155 3.25102 15.5526C2.76609 14.8186 2.7076 13.7979 2.5906 11.7565L2.13379 3.78564" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"></path>
                <path d="M14.6 3.78564H1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"></path>
                <path d="M10.8639 3.78558L10.3481 2.66476C10.0055 1.92024 9.83421 1.54798 9.53869 1.31581C9.47314 1.26431 9.40373 1.2185 9.33115 1.17883C9.00391 1 8.61117 1 7.82571 1C7.02051 1 6.61792 1 6.28525 1.18633C6.21152 1.22763 6.14116 1.27529 6.07491 1.32883C5.77597 1.57041 5.60898 1.95629 5.27501 2.72806L4.81738 3.78558" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"></path>
                <path d="M5.91113 12.5405L5.91113 7.76525" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"></path>
                <path d="M9.68848 12.5399L9.68848 7.76465" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"></path>
            </svg>
        `
    };

    let supportState = {
        opened: false,
        uploadStatus: false,
        firstMessagesLoaded: false,
        isUpdatingMessages: false
    };

    function mountSupportChatAtDocumentRoot() {
        const supportRoot = document.querySelector(".support-chat");

        if (supportRoot && supportRoot.parentElement !== document.body) {
            document.body.appendChild(supportRoot);
        }
    }

    function getSupportElements() {
        return {
            supportButton: document.querySelector(".support-button"),
            chatBox: document.querySelector(".chat-box"),
            supportHide: document.getElementById("support-hide"),
            chatBody: document.getElementById("chat_box_body"),
            chatMessages: document.getElementById("chat_messages"),
            chatInput: document.getElementById("chat_input"),
            supportSend: document.getElementById("support_send"),
            supportPhotoInput: document.getElementById("support_photo_input"),
            supportLinkPhoto: document.getElementById("support_link_photo"),
            supportPhotoSize: document.getElementById("support_photo_size"),
            userAuthorized: document.getElementById("user-authorized")
        };
    }

    function isUserAuthorized(elements) {
        return elements.userAuthorized && elements.userAuthorized.value !== "false";
    }

    function isSupportChatOpen(elements) {
        return elements.chatBox && elements.chatBox.classList.contains("open");
    }

    function openSupportChat() {
        const elements = getSupportElements();

        if (!elements.chatBox || !elements.supportButton) {
            return;
        }

        updateSupportMessages(true, true);

        elements.chatBox.classList.remove("closing");
        elements.chatBox.classList.add("open");
        elements.supportButton.style.display = "none";
        document.body.classList.add("support-chat-open");

        supportState.opened = true;

        $(".support-unviewed").css("display", "none");
    }

    function closeSupportChat() {
        const elements = getSupportElements();

        if (!elements.chatBox || !elements.supportButton) {
            return;
        }

        elements.chatBox.classList.remove("open");
        elements.chatBox.classList.add("closing");
        elements.supportButton.style.display = "flex";
        document.body.classList.remove("support-chat-open");

        supportState.opened = false;

        setTimeout(function () {
            elements.chatBox.classList.remove("closing");
        }, 300);
    }

    function scrollSupportToBottom(behavior) {
        const elements = getSupportElements();

        if (!elements.chatBody) {
            return;
        }

        elements.chatBody.scrollTo({
            top: elements.chatBody.scrollHeight,
            behavior: behavior || "smooth"
        });
    }

    function isSupportNearBottom() {
        const elements = getSupportElements();

        if (!elements.chatBody) {
            return true;
        }

        const distance = elements.chatBody.scrollHeight - elements.chatBody.scrollTop - elements.chatBody.clientHeight;

        return distance < 120;
    }

    function normalizeSupportMessageHtml(html) {
        const template = document.createElement("template");
        template.innerHTML = html.trim();

        const directMessages = template.content.querySelectorAll(".support__my-message, .support__support-message");

        directMessages.forEach(function (message, index) {
            message.classList.add("support-chat-message");

            if (!message.dataset.messageId) {
                const text = message.innerText || "";
                const image = message.querySelector("img");
                const imageSrc = image ? image.getAttribute("src") : "";
                message.dataset.messageId = createSimpleHash(text + imageSrc + index);
            }
        });

        return template;
    }

    function createSimpleHash(value) {
        let hash = 0;

        if (!value || value.length === 0) {
            return "empty";
        }

        for (let i = 0; i < value.length; i++) {
            hash = ((hash << 5) - hash) + value.charCodeAt(i);
            hash |= 0;
        }

        return "msg_" + Math.abs(hash);
    }

    function updateSupportMessagesSmooth(html, shouldScroll, forceReplace) {
        const elements = getSupportElements();

        if (!elements.chatMessages) {
            return;
        }

        const template = normalizeSupportMessageHtml(html);
        const incomingMessages = template.content.querySelectorAll(".support-chat-message");

        if (!supportState.firstMessagesLoaded || forceReplace) {
            elements.chatMessages.innerHTML = "";
            incomingMessages.forEach(function (message) {
                elements.chatMessages.appendChild(message);
            });

            supportState.firstMessagesLoaded = true;

            if (shouldScroll) {
                requestAnimationFrame(function () {
                    scrollSupportToBottom("auto");
                });
            }

            return;
        }

        let added = false;
        let changed = false;
        const wasNearBottom = isSupportNearBottom();
        const previousTop = elements.chatBody ? elements.chatBody.scrollTop : 0;
        const previousOverflowAnchor = elements.chatBody?.style.overflowAnchor;
        const readingAnchor = elements.chatBody && Array.from(elements.chatMessages.children).find(node =>
            node.getBoundingClientRect().bottom > elements.chatBody.getBoundingClientRect().top);
        const anchorId = readingAnchor?.dataset.messageId;
        const anchorTop = readingAnchor?.getBoundingClientRect().top;

        incomingMessages.forEach(function (incoming) {
            const id = incoming.dataset.messageId;

            if (!id) {
                return;
            }

            const exists = elements.chatMessages.querySelector(`.support-chat-message[data-message-id="${CSS.escape(id)}"]`);

            if (exists) {
                if (exists.querySelector('.support-message')?.innerHTML !== incoming.querySelector('.support-message')?.innerHTML
                    || exists.querySelector('.support-date')?.innerHTML !== incoming.querySelector('.support-date')?.innerHTML) {
                    if (elements.chatBody) elements.chatBody.style.overflowAnchor = 'none';
                    exists.replaceWith(incoming);
                    changed = true;
                }
                return;
            }

            if (incoming.classList.contains("support__my-message")) {
                incoming.classList.add("message-new-my");
            }

            if (incoming.classList.contains("support__support-message")) {
                incoming.classList.add("message-new-support");
            }

            elements.chatMessages.appendChild(incoming);
            added = true;
        });

        if ((added || changed) && (shouldScroll || wasNearBottom)) {
            requestAnimationFrame(function () {
                scrollSupportToBottom(added ? "smooth" : "auto");
            });
        } else if (changed && elements.chatBody) {
            const anchor = anchorId && elements.chatMessages.querySelector(`[data-message-id="${CSS.escape(anchorId)}"]`);
            const offset = anchor ? anchor.getBoundingClientRect().top - anchorTop : 0;
            const behavior = elements.chatBody.style.scrollBehavior;
            elements.chatBody.style.scrollBehavior = 'auto';
            elements.chatBody.scrollTop = previousTop + offset;
            elements.chatBody.style.scrollBehavior = behavior;
        }
        if (changed && elements.chatBody) elements.chatBody.style.overflowAnchor = previousOverflowAnchor;
    }

    function updateSupportMessages(shouldScroll, forceReplace) {
        const elements = getSupportElements();

        if (!elements.chatMessages || supportState.isUpdatingMessages) {
            return;
        }

        supportState.isUpdatingMessages = true;

        $.ajax({
            url: SUPPORT_CONFIG.messagesUrl,
            type: "GET",
            cache: false,
            success: function (response) {
                updateSupportMessagesSmooth(response, shouldScroll, forceReplace);
            },
            complete: function () {
                supportState.isUpdatingMessages = false;
            }
        });
    }

    function sendSupportMessage(event) {
        if (event) {
            event.preventDefault();
        }

        const elements = getSupportElements();
        const btn = $("#support_send");

        if (!elements.chatInput || !elements.supportPhotoInput || btn.attr("disabled") === "disabled") {
            return;
        }

        const message = elements.chatInput.value;
        const image = elements.supportPhotoInput.files && elements.supportPhotoInput.files[0]
            ? elements.supportPhotoInput.files[0]
            : null;

        if (!image && (!message || message.trim().length < 1)) {
            noti(getMessage("support.message.is.empty"), "error");
            return;
        }

        if (message && message.length > SUPPORT_CONFIG.maxMessageLength) {
            noti(getMessage("support.message.length.limit"), "error");
            return;
        }

        btn.addClass("send-disabled");
        btn.attr("disabled", "disabled");

        const formData = new FormData();

        if (message && message.trim().length > 0) {
            formData.append("message", message);
        }

        if (image) {
            formData.append("image", image);
        }

        $.ajax({
            url: SUPPORT_CONFIG.sendUrl,
            data: formData,
            cache: false,
            contentType: false,
            processData: false,
            type: "POST",
            success: function (response) {
                btn.removeClass("send-disabled");
                btn.removeAttr("disabled");

                if (response === "success") {
                    elements.chatInput.value = "";
                    autoResizeSupportTextarea();
                    resetSupportFileUpload();

                    updateSupportMessages(true, false);
                    return;
                }

                if (response === "support_ban") {
                    errorPopup("SUPPORT");
                    return;
                }

                noti(getMessage(response), "error");
            },
            error: function () {
                btn.removeClass("send-disabled");
                btn.removeAttr("disabled");
                noti(getMessage("error"), "error");
            }
        });
    }

    function initSupportTextareaAutoResize() {
        const elements = getSupportElements();

        if (!elements.chatInput) {
            return;
        }

        elements.chatInput.addEventListener("input", autoResizeSupportTextarea);

        elements.chatInput.addEventListener("keydown", function (event) {
            if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                sendSupportMessage(event);
            }
        });

        autoResizeSupportTextarea();
    }

    function autoResizeSupportTextarea() {
        const elements = getSupportElements();

        if (!elements.chatInput) {
            return;
        }

        elements.chatInput.style.height = "auto";
        elements.chatInput.style.height = Math.min(elements.chatInput.scrollHeight, 112) + "px";
    }

    function initSupportFileUpload() {
        const elements = getSupportElements();

        if (!elements.supportLinkPhoto || !elements.supportPhotoInput) {
            return;
        }

        elements.supportLinkPhoto.addEventListener("click", function (event) {
            event.preventDefault();

            if (supportState.uploadStatus) {
                resetSupportFileUpload();
                return;
            }

            elements.supportPhotoInput.click();
        });

        elements.supportPhotoInput.addEventListener("change", function (event) {
            if (!this.files || this.files.length === 0) {
                return;
            }

            const photoSize = this.files[0].size;

            if (photoSize > SUPPORT_CONFIG.maxImageSize) {
                noti(getMessage("support.limit.image.size"), "error");
                event.preventDefault();
                resetSupportFileUpload();
                return;
            }

            elements.supportLinkPhoto.innerHTML = SUPPORT_ICONS.delete;

            if (elements.supportPhotoSize) {
                elements.supportPhotoSize.style.display = "block";
                elements.supportPhotoSize.textContent = formatBytes(photoSize, 2);
            }

            supportState.uploadStatus = true;
        });

        elements.supportPhotoInput.addEventListener("click", function (event) {
            if (this.files && this.files.length > 0) {
                noti(getMessage("support.limit.images.count"), "error");
                event.preventDefault();
            }
        });
    }

    function resetSupportFileUpload() {
        const elements = getSupportElements();

        if (!elements.supportPhotoInput || !elements.supportLinkPhoto) {
            return;
        }

        const input = $("#support_photo_input");
        input.wrap("<form>").closest("form").get(0).reset();
        input.unwrap();

        if (elements.supportPhotoSize) {
            elements.supportPhotoSize.style.display = "none";
            elements.supportPhotoSize.textContent = "";
        }

        elements.supportLinkPhoto.innerHTML = SUPPORT_ICONS.attach;
        supportState.uploadStatus = false;
    }

    function initSupportToggle() {
        const elements = getSupportElements();

        if (!elements.supportButton) {
            return;
        }

        if (!isUserAuthorized(elements)) {
            elements.supportButton.addEventListener("click", function (event) {
                event.preventDefault();
                location.replace(SUPPORT_CONFIG.signinUrl);
            });
            return;
        }

        elements.supportButton.addEventListener("click", function (event) {
            event.preventDefault();
            openSupportChat();
        });

        if (elements.supportHide) {
            elements.supportHide.addEventListener("click", function (event) {
                event.preventDefault();
                closeSupportChat();
            });
        }

        document.addEventListener("click", function (event) {
            const clickedChat = event.target.closest(".chat-box");
            const clickedButton = event.target.closest(".support-button");

            if (supportState.opened && !clickedChat && !clickedButton) {
                closeSupportChat();
            }
        });
    }

    function initSupportSendButton() {
        const elements = getSupportElements();

        if (!elements.supportSend) {
            return;
        }

        elements.supportSend.addEventListener("click", sendSupportMessage);
    }

    function updateSupportCounter(count) {
        const counter = $(".support-unviewed");

        if (count > 0) {
            counter.html(String(count));
            counter.css("display", "flex");
        } else {
            counter.css("display", "none");
        }
    }

    function checkSupportProfileUpdates() {
        const elements = getSupportElements();

        $.ajax({
            url: SUPPORT_CONFIG.profileUpdatesUrl,
            type: "POST",
            contentType: "application/json",
            data: JSON.stringify({
                action: "GET_UPDATES"
            }),
            success: function (response) {
                let json;

                try {
                    json = JSON.parse(response);
                } catch (error) {
                    return;
                }

                const supportUnviewed = parseInt(json["support_unviewed"] || "0");

                if (!isSupportChatOpen(elements) && supportUnviewed > 0) {
                    updateSupportCounter(supportUnviewed);
                }

                if (json["alert"]) {
                    handleSupportAlert(json["alert"]);
                }
            }
        });
    }

    function handleSupportAlert(alert) {
        const type = alert["type"];
        const message = alert["message"];

        if (type === "NOTIFICATION") {
            noti(message, "success");
            return;
        }

        if (type === "ALERT") {
            popup(getMessage("popup.alert.info.title"), message, "assets/img/info.svg", "success", true);
            return;
        }

        if (type === "BONUS") {
            popup(getMessage("popup.alert.bonus.title"), message, "assets/img/gift.svg", "success", true, function () {
                location.reload();
            });
        }
    }

    function initSupportInterval() {
        setInterval(function () {
            const elements = getSupportElements();

            if (isSupportChatOpen(elements)) {
                updateSupportMessages(false, false);
            }

            checkSupportProfileUpdates();
        }, SUPPORT_CONFIG.updateInterval);
    }

    function initSupportChatUi() {
        mountSupportChatAtDocumentRoot();

        const elements = getSupportElements();

        if (!elements.supportButton) {
            return;
        }

        initSupportToggle();

        if (!isUserAuthorized(elements)) {
            return;
        }

        initSupportSendButton();
        initSupportTextareaAutoResize();
        initSupportFileUpload();
        initSupportInterval();
    }

    document.addEventListener("DOMContentLoaded", initSupportChatUi);

    window.supportChat = {
        open: openSupportChat,
        close: closeSupportChat,
        update: updateSupportMessages,
        scrollToBottom: scrollSupportToBottom,
        resetFileUpload: resetSupportFileUpload
    };
})();
