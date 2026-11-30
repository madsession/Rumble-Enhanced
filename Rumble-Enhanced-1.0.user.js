// ==UserScript==
// @name         Rumble: Enhanced
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  Fade or hide watched videos. Hide shorts on channel pages. Enforce highest resolution on videos (Panel hidden on video pages).
// @author       madsession
// @icon         https://www.google.com/s2/favicons?sz=64&domain=rumble.com
// @match        https://rumble.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// ==/UserScript==

(function() {
    'use strict';

    // --- Configuration & Storage Keys ---
    const WATCHED_MODE_KEY = 'rc_watched_mode';
    const HIDE_SHORTS_KEY = 'rc_hide_shorts';

    // Check if the current page is a video watch page
    const isVideoPage = /^https:\/\/rumble\.com\/v[0-9a-zA-Z]/i.test(window.location.href);

    // --- Create Floating Control Panel (Only on non-video pages like home, feeds, channels) ---
    let watchedModeCheckbox = null;
    let hideShortsCheckbox = null;

    function syncWatchedCheckbox(mode) {
        if (!watchedModeCheckbox) return;
        if (mode === 'fade') {
            watchedModeCheckbox.checked = true;
            watchedModeCheckbox.indeterminate = false;
        } else if (mode === 'hide') {
            watchedModeCheckbox.checked = true;
            watchedModeCheckbox.indeterminate = true;
        } else {
            watchedModeCheckbox.checked = false;
            watchedModeCheckbox.indeterminate = false;
        }
    }

    if (!isVideoPage) {
        const panel = document.createElement('div');
        panel.innerHTML = `
            <div id="rumble-cleaner-panel" style="
                position: fixed;
                top: 70px;
                right: 20px;
                z-index: 99999;
                background: #1b1b1b;
                color: #fff;
                padding: 12px 16px;
                border-radius: 8px;
                box-shadow: 0 4px 12px rgba(0,0,0,0.5);
                font-family: sans-serif;
                font-size: 14px;
                display: flex;
                flex-direction: column;
                gap: 8px;
                border: 1px solid #333;
            ">
                <div style="font-weight: bold; margin-bottom: 4px; border-bottom: 1px solid #444; padding-bottom: 4px;">Rumble Tweaks</div>
                <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                    <input type="checkbox" id="toggle-fade-watched" style="cursor: pointer;"> Watched Videos Mode
                </label>
                <label style="display: flex; align-items: center; gap: 8px; cursor: pointer;">
                    <input type="checkbox" id="toggle-hide-shorts" style="cursor: pointer;"> Hide Shorts Completely
                </label>
            </div>
        `;
        document.body.appendChild(panel);

        watchedModeCheckbox = document.getElementById('toggle-fade-watched');
        hideShortsCheckbox = document.getElementById('toggle-hide-shorts');

        const savedWatchedMode = GM_getValue(WATCHED_MODE_KEY, 'off');
        const savedHideShorts = GM_getValue(HIDE_SHORTS_KEY, false);

        hideShortsCheckbox.checked = Boolean(savedHideShorts);
        syncWatchedCheckbox(savedWatchedMode);

        // --- Event Listeners for Toggles ---
        watchedModeCheckbox.addEventListener('change', () => {
            let currentMode = GM_getValue(WATCHED_MODE_KEY, 'off');
            let nextMode = 'off';

            if (currentMode === 'off') {
                nextMode = 'fade';
            } else if (currentMode === 'fade') {
                nextMode = 'hide';
            } else {
                nextMode = 'off';
            }

            GM_setValue(WATCHED_MODE_KEY, nextMode);
            syncWatchedCheckbox(nextMode);
            processRumblePage();
        });

        hideShortsCheckbox.addEventListener('change', (e) => {
            GM_setValue(HIDE_SHORTS_KEY, e.target.checked);
            processRumblePage();
        });
    }

    function isWatchedCard(card) {
        if (
            card.hasAttribute('watch-progress') ||
            card.hasAttribute('data-watch-progress') ||
            card.querySelector('[watch-progress], [data-watch-progress]')
        ) {
            return true;
        }

        // Fallback: check progress bar / watched badge / "Watched" label inside card
        const progressEl = card.querySelector(
            '[class*="progress"], [class*="watched"], [aria-label*="watched" i]'
        );
        if (progressEl) {
            const styleWidth = parseFloat(progressEl.style?.width);
            const ariaVal = parseFloat(progressEl.getAttribute?.('aria-valuenow'));
            const text = (progressEl.textContent || '').trim().toLowerCase();
            if (
                (!Number.isNaN(styleWidth) && styleWidth > 0) ||
                (!Number.isNaN(ariaVal) && ariaVal > 0) ||
                /\bwatched\b/.test(text)
            ) {
                return true;
            }
        }

        return false;
    }

    function getVideoCards() {
        const rawCards = Array.from(
            document.querySelectorAll('rum-card-video, .videostream, rum-video-thumbnail')
        );

        // Deduplicate nested matches: if a container card is present, prefer the card over inner thumbnail
        return rawCards.filter(el => {
            if (el.tagName === 'RUM-VIDEO-THUMBNAIL') {
                const parentCard = el.closest('rum-card-video, .videostream');
                if (parentCard && rawCards.includes(parentCard)) {
                    return false;
                }
            }
            return true;
        });
    }

    // --- Main Processing Function for Grid Items & Shorts ---
    function processRumblePage() {
        if (isVideoPage) return; // Skip grid processing if we are on a direct video page

        const watchedMode = GM_getValue(WATCHED_MODE_KEY, 'off');
        const shouldHideShorts = GM_getValue(HIDE_SHORTS_KEY, false);

        // 1. Handle Watched Videos
        const cards = getVideoCards();
        cards.forEach(card => {
            const hasWatched = isWatchedCard(card);

            if (hasWatched) {
                if (watchedMode === 'fade') {
                    card.style.display = '';
                    card.style.opacity = '0.2';
                    card.style.transition = 'opacity 0.3s ease';
                } else if (watchedMode === 'hide') {
                    card.style.display = 'none';
                    card.style.opacity = '';
                } else {
                    card.style.display = '';
                    card.style.opacity = '1';
                }
            } else {
                card.style.display = '';
                card.style.opacity = '1';
            }
        });

        // 2. Handle Shorts (rum-shorts-row and div#shorts_videos)
        const shortsElements = document.querySelectorAll('rum-shorts-row, div#shorts_videos');
        shortsElements.forEach(el => {
            el.style.display = shouldHideShorts ? 'none' : '';
        });
    }

    // --- Quality Enforcer Variables ---
    let $url = "";
    let $click_times = 0;

    const simpleClick = (async (target, a)=>{
        if(target){
            target.click();
        }
        if(a){
            $click_times++;
        }
    });

    // --- Interval strictly for Quality Resolution Switching ---
    setInterval(() => {
        let url = document.URL;
        if(url != $url){
            try{
                let playback = document.getElementsByClassName("touched_overlay_item")[0].nextElementSibling.lastChild.lastChild;
                let playback_click = playback.firstChild;
                simpleClick(playback_click);
                let quality = playback.lastChild.lastChild.lastChild;
                simpleClick(quality, true);
            }catch{/*do nothing*/}

            if($click_times > 3){$click_times = 0;
                $url = url;
            }
        }
    }, 500);

    // --- Dynamic Observer handles UI filtering natively ---
    const observer = new MutationObserver(() => {
        processRumblePage();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    processRumblePage();

    // --- REAL-TIME CROSS-TAB SYNCHRONIZATION ---
    [WATCHED_MODE_KEY, HIDE_SHORTS_KEY].forEach(key => {
        GM_addValueChangeListener(key, (name, oldValue, newValue, remote) => {
            if (remote) {
                if (!isVideoPage && watchedModeCheckbox && hideShortsCheckbox) {
                    if (name === WATCHED_MODE_KEY) {
                        syncWatchedCheckbox(newValue);
                    } else if (name === HIDE_SHORTS_KEY) {
                        hideShortsCheckbox.checked = Boolean(newValue);
                    }
                }
                processRumblePage();
            }
        });
    });
})();
