# GASへの手動反映 / Manual GAS updates

現在はclaspもGitHubからの自動デプロイも使用しません。GitHubはコード管理・差分確認・PR・自動テストのために使います。認証情報や本番IDをGitHubへ登録する必要はありません。

1. GitHubの変更を確認し、PRのCIが成功したものをmainへ取り込みます。
2. 既存のGASプロジェクトをブラウザで開きます。
3. Code.gsとHTMLファイルIndexへ、GitHubのCode.gs・Index.htmlの内容を保存します。
4. 「デプロイを管理」で現在使っているデプロイを編集し、新バージョンに更新します。既存デプロイを更新すれば公開URLを維持できます。
5. スマホの係画面と速報を確認します。計時中の更新は避け、別のテスト用デプロイで先に確認してください。

初期設定や移行が必要な変更だけは、その版の説明に従ってください。通常の更新のたびにsetupTournamentを実行したり、シートやスクリプトプロパティを消したりする必要はありません。

切り戻しは同じデプロイを既知の正常な以前のバージョンへ戻します。これはシートのデータ変更やプロパティの変更を取り消す操作ではありません。

GitHub上の編集・PR・CIはMacを起動しなくても行えます。GASへの反映は、Googleアカウントでログインしたブラウザから手動で行います。将来自動反映が必要になった時点で、認証・既存ID・承認・バックアップを改めて設計します。

## English

Use GitHub for source control, pull requests and CI. Copy reviewed Code.gs and Index.html into the existing GAS project, save them, and update the same deployment to a new version. The URL remains unchanged. Test separately before updating an active event. Do not delete Sheets or Script Properties. No clasp credentials, production secrets or automatic deployment are needed.
