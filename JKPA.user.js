
// ==UserScript==
// @name         Arcalive Peeker
// @description  아카라이브 게시글을 페이지에서 우클릭으로 열람 가능
// @namespace    http://tampermonkey.net/
// @version      0.5
// @author       JKAKK
// @match        https://arca.live/*
// @updateURL    https://raw.githubusercontent.com/junsarakill/jk-peek-arcalive/main/JKPA.user.js
// @downloadURL  https://raw.githubusercontent.com/junsarakill/jk-peek-arcalive/main/JKPA.user.js
// @grant        none
// @noframes
// ==/UserScript==

(function()
{
    'use strict';

    const IS_DEBUG = false;

    // 게시글 스크롤 이벤트용
    let scrollTargetY = 0;
    let scrollCurrentY = 0;
    let scrollAnimating = false;

    // 팝업 HTML 생성
    function createPopupHTML()
    {
        const overlay = document.createElement('div');

        overlay.id = 'jkpa-overlay';

        overlay.innerHTML = `
            <div id="jkpa-popup">
                <div id="jkpa-header">
                    <span>게시글 엿보기</span>
                    <div>
                        <button id="jkpa-close">✕</button>
                    </div>
                </div>
                <iframe id="jkpa-frame"></iframe>
            </div>
        `;

        return overlay;
    }

    // 팝업 CSS 생성
    function createPopupCSS()
    {
        const style = document.createElement('style');

        style.id = 'jkpa-style';

        style.textContent = `
            #jkpa-overlay
            {
                position: fixed;
                inset: 0;
                z-index: 2147483647;
                background: rgba(0, 0, 0, 0.65);
                display: flex;
                align-items: center;
                justify-content: center;
                pointer-events: auto;
            }

            #jkpa-popup
            {
                /* 기존 85vw에서 줄여 화면 좌우 여백 확보 */
                width: 75vw;
                /* 초광폭 모니터에서 팝업이 지나치게 커지는 것 방지 */
                max-width: 1100px;
                height: 88vh;
                background: #fff;
                border-radius: 10px;
                overflow: hidden;
                display: flex;
                flex-direction: column;
                box-shadow: 0 5px 30px rgba(0, 0, 0, 0.4);
            }

            #jkpa-header
            {
                height: 42px;
                min-height: 42px;
                background: #252525;
                color: white;
                display: flex;
                align-items: center;
                justify-content: space-between;
                padding: 0 12px;
                font-size: 14px;
            }

            #jkpa-header button
            {
                border: none;
                padding: 6px 12px;
                margin-left: 5px;
                border-radius: 4px;
                cursor: pointer;
            }

            #jkpa-frame
            {
                width: 100%;
                height: 100%;
                border: none;
                background: white;
            }
        `;

        return style;
    }

    

    function createPopup(url)
    {
        closePopup();

        const overlay = createPopupHTML();
        const style = createPopupCSS();

        document.head.appendChild(style);
        document.body.appendChild(overlay);

        const frame = overlay.querySelector('#jkpa-frame');

        frame.addEventListener('load', () => {
            hideRightSidebar(frame);
        });

        frame.src = url;

        overlay.querySelector('#jkpa-close').addEventListener('click', closePopup);

        // 오버레이 전체에서 스크롤을 iframe으로 전달
        overlay.addEventListener('wheel', (e) =>
        {
            if (e.target === frame)
                return;

            e.preventDefault();

            const doc = frame.contentDocument;
            if (!doc)
                return;

            if (!scrollAnimating)
            {
                scrollCurrentY = doc.scrollingElement.scrollTop;
                scrollTargetY = scrollCurrentY;
            }

            animatePopupScroll(e.deltaY);
        },
        {
            passive: false
        });

        // 배경(오버레이) 클릭 감지
        overlay.addEventListener('click', (e) =>
        {
            if (e.target === overlay)
            {
                log('배경 부분 클릭');
                closePopup();
            }
        });
    }

    // 팝업 닫기
    function closePopup()
    {
        const overlay = document.querySelector('#jkpa-overlay');
        const style = document.querySelector('#jkpa-style');

        overlay?.remove();
        style?.remove();

        log('팝업 제거 완료');
    }

    // 배경 스크롤을 게시글 스크롤로 변환
    function animatePopupScroll(target)
    {
        scrollTargetY += target;

        if (scrollAnimating)
            return;

        scrollAnimating = true;

        function animate()
        {
            const diff = scrollTargetY - scrollCurrentY;

            if (Math.abs(diff) < 0.5)
            {
                scrollCurrentY = scrollTargetY;
                scrollAnimating = false;
                return;
            }

            scrollCurrentY += diff * 0.35;

            const frame = document.querySelector('#jkpa-frame');
            const doc = frame?.contentDocument;

            if (doc?.scrollingElement)
                doc.scrollingElement.scrollTop = scrollCurrentY;

            requestAnimationFrame(animate);
        }

        requestAnimationFrame(animate);
    }

    
    // 우측 사이드바 및 하단/포함 게시글 목록 제거 및 본문 영역 확장
    function hideRightSidebar(target)
    {
        if (!target)
            return;

        const doc = target.tagName === 'IFRAME' 
                    ? target.contentDocument : target;

        if (!doc)
            return;

        removeUnnecessaryElements(doc);
        expandArticleContent(doc);
    }

    // 불필요한 요소 제거
    function removeUnnecessaryElements(doc)
    {
        const elements =
        [
            {
                selector: 'aside.sidebar.right-sidebar',
                message: '우측 사이드바 제거 완료'
            },
            {
                selector: 'div.included-article-list',
                message: 'included-article-list 제거 완료'
            },
            {
                selector: 'div.btns-board',
                message: 'btns-board 제거 완료'
            }
        ];

        elements.forEach(({ selector, message }) =>
        {
            const element = doc.querySelector(selector);

            if (element)
            {
                element.remove();
                log(message);
            }
        });
    }

    // 본문 영역 확장
    function expandArticleContent(doc)
    {
        // 본문 기준 상위 컨테이너 확장
        const article = doc.querySelector('article.board-article, article.containe-fluid');

        if (article && article.parentElement)
            article.parentElement.classList.add('jkpa-expanded-parent');

        // 확장 스타일 적용
        applyArticleExpansionStyle(doc);
    }

    // 본문 확장 CSS 적용
    function applyArticleExpansionStyle(doc)
    {
        const styleId = 'jkpa-wide-body-style';

        if (doc.getElementById(styleId))
            return;

        const style = doc.createElement('style');

        style.id = styleId;
        style.textContent = `
            aside.sidebar.right-sidebar,
            div.included-article-list
            {
                display: none !important;
                width: 0 !important;
            }

            .jkpa-expanded-parent
            {
                display: block !important;
                grid-template-columns: minmax(0, 1fr) !important;
                max-width: 100% !important;
                width: 100% !important;
            }

            article.containe-fluid.board-article,
            article.board-article,
            .article-view
            {
                max-width: 100% !important;
                width: 100% !important;
                flex: 0 0 100% !important;
                grid-column: 1 / -1 !important;
            }
        `;

        (doc.head || doc.body || doc).appendChild(style);
    }


    function log(msg)
    {
        if(IS_DEBUG)
            console.log(`[JKPA] ${msg}`);
    }

    // MARK: 실행 영역

    log("스크립트 시작")

    // ESC 키로 닫기
    document.addEventListener('keydown', function(e)
    {
        if (e.key === 'Escape')
            closePopup();
    });

    // 게시글 우클릭 감지
    document.addEventListener('contextmenu', function(e)
    {
        const article = e.target.closest('.vrow.column');

        if (!article)
            return;

        const link = article.matches('a[href]')
            ? article
            : article.querySelector('a[href]');

        if (!link)
            return;

        const url = new URL(link.href, location.origin);

        // 게시글 주소인지 확인
        if (!/^\/b\/[^/]+\/\d+/.test(url.pathname))
            return;

        e.preventDefault();

        createPopup(url.href);
    });

    // [ ] 방문기록
})();
