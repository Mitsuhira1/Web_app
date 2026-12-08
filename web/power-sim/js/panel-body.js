/* 給水・復水タブ・タービン・復水器タブ: 欄の中身(見出しの下)を .pbody にまとめ、行の間を均等に空ける(css/panel-c.css)。
       列の見出し(.vrow.h)はすぐ下の行と離れないよう、一緒にまとめる(2026-12-08 ユーザーの指示「空きが大きい」) */
    (function(){document.querySelectorAll('#view-feed .col>.panel,#view-turb .col>.panel').forEach(function(p){
      if(p.querySelector(':scope>.pbody'))return;var b=document.createElement('div');b.className='pbody';
      var all=[].slice.call(p.children),h=all.findIndex(function(c){return c.classList.contains('pttl')}),kids=all.slice(h+1);   // 最初の見出しの後ろを順に(欄の中の 2 つ目の見出しもそのままの順で)
      for(var k=0;k<kids.length;k++){var c=kids[k];
        if(c.classList.contains('vrow')&&c.classList.contains('h')&&kids[k+1]){var g=document.createElement('div');g.appendChild(c);g.appendChild(kids[++k]);b.appendChild(g);}
        else b.appendChild(c);}
      p.appendChild(b);});})();
