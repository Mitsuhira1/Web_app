/* メニューを開いた時: 何も出ない白い画面の代わりに、読み込みの窓を先に出す(js/loadwin.js)。閉じるのは js/menu.js の init() の最後。
 * CSS は index.html の <body> の最初で読む(<head> に置くと、全部読み終わるまで窓も出せない)。 */
if (window.parent === window) window.PPSLoad.open('', '', window, location.href);
