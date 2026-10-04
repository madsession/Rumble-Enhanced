// ==UserScript==
// @name         Rumble: Enhanced
// @namespace    http://tampermonkey.net/
// @version      1.0
// @description  Fade or hide watched videos. Hide shorts. Enforce highest resolution on videos (Panel hidden on video pages).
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

        watchedModeCheckbox.checked = savedWatchedMode !== 'off';
        hideShortsCheckbox.checked = Boolean(savedHideShorts);

        if (savedWatchedMode === 'fade') {
            watchedModeCheckbox.checked = true;
            watchedModeCheckbox.indeterminate = false;
        } else if (savedWatchedMode === 'hide') {
            watchedModeCheckbox.checked = true;
            watchedModeCheckbox.indeterminate = true;
        }

        // --- Event Listeners for Toggles ---
        watchedModeCheckbox.addEventListener('change', () => {
            let currentMode = GM_getValue(WATCHED_MODE_KEY, 'off');

            if (currentMode === 'off') {
                GM_setValue(WATCHED_MODE_KEY, 'fade');
                watchedModeCheckbox.checked = true;
                watchedModeCheckbox.indeterminate = false;
            } else if (currentMode === 'fade') {
                GM_setValue(WATCHED_MODE_KEY, 'hide');
                watchedModeCheckbox.checked = true;
                watchedModeCheckbox.indeterminate = true;
            } else {
                GM_setValue(WATCHED_MODE_KEY, 'off');
                watchedModeCheckbox.checked = false;
                watchedModeCheckbox.indeterminate = false;
            }
            processRumblePage();
        });

        hideShortsCheckbox.addEventListener('change', (e) => {
            GM_setValue(HIDE_SHORTS_KEY, e.target.checked);
            processRumblePage();
        });
    }

    // --- Main Processing Function for Grid Items & Shorts ---
    function processRumblePage() {
        if (isVideoPage) return; // Skip grid processing if we are on a direct video page

        const watchedMode = GM_getValue(WATCHED_MODE_KEY, 'off');
        const shouldHideShorts = GM_getValue(HIDE_SHORTS_KEY, false);

        // 1. Handle Watched Videos
        const thumbnails = document.querySelectorAll('rum-video-thumbnail');
        thumbnails.forEach(thumb => {
            const hasWatched = thumb.hasAttribute('watch-progress') || thumb.querySelector('[watch-progress]');

            if (hasWatched) {
                if (watchedMode === 'fade') {
                    thumb.style.display = '';
                    thumb.style.opacity = '0.2';
                    thumb.style.transition = 'opacity 0.3s ease';
                } else if (watchedMode === 'hide') {
                    thumb.style.display = 'none';
                } else {
                    thumb.style.display = '';
                    thumb.style.opacity = '1';
                }
            } else {
                thumb.style.display = '';
                thumb.style.opacity = '1';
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
                        if (newValue === 'fade') {
                            watchedModeCheckbox.checked = true;
                            watchedModeCheckbox.indeterminate = false;
                        } else if (newValue === 'hide') {
                            watchedModeCheckbox.checked = true;
                            watchedModeCheckbox.indeterminate = true;
                        } else {
                            watchedModeCheckbox.checked = false;
                            watchedModeCheckbox.indeterminate = false;
                        }
                    } else if (name === HIDE_SHORTS_KEY) {
                        hideShortsCheckbox.checked = Boolean(newValue);
                    }
                }
                processRumblePage();
            }
        });
    });
})();