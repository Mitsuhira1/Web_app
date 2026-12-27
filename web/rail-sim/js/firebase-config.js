/* Firebase の接続先。発電所シミュレータと同じプロジェクトを使い、置き場所は railsim/ に分ける。
 * この値は公開してよい物(だれが何を読み書きできるかは database-rules.json の規則で守る) */
window.RS.fb = {
  apiKey: 'AIzaSyBzDsAtLsO1r9fNdp4Cnu_7YntiXrZ2Nlk', authDomain: 'elecsim-921c5.firebaseapp.com',
  databaseURL: 'https://elecsim-921c5-default-rtdb.asia-southeast1.firebasedatabase.app', projectId: 'elecsim-921c5',
  storageBucket: 'elecsim-921c5.firebasestorage.app', messagingSenderId: '909376274252', appId: '1:909376274252:web:2a0d10c6f8e26b9b1619e9'
};
