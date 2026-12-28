/* Firebase の接続先。運転指令だけのプロジェクト(発電所シミュレータとは別。2026-12-28)。
 * この値は公開してよい物(だれが何を読み書きできるかは database-rules.json の規則で守る) */
window.RS = window.RS || {};
window.RS.fb = {
  apiKey: 'AIzaSyCeyDAf6HbT5UdGWgMXgOqn4brUukGqGfk', authDomain: 'railwaysim-6d61f.firebaseapp.com',
  databaseURL: 'https://railwaysim-6d61f-default-rtdb.asia-southeast1.firebasedatabase.app', projectId: 'railwaysim-6d61f',
  storageBucket: 'railwaysim-6d61f.firebasestorage.app', messagingSenderId: '539357753853', appId: '1:539357753853:web:7faf4ec97052ea4e4ea994'
};
