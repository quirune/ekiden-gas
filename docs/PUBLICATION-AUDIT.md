# 公開準備の監査 / Publication audit

## Scope and findings

- 元フォルダは Code.gs・Index.html・README・合成データによるテストのみ。`.git` がなく、元フォルダの過去コミット履歴は存在しません。別のPC・リポジトリ・バックアップの履歴までは未検査です。
- 現行ソースに実名名簿、実記録、本番スプレッドシートID、GASプロジェクトID、デプロイID、OAuth秘密情報、係別の実URLの直書きは確認していません。GASのプロパティとスプシへ分離済みです。
- 添付された実名入りExcel、現場写真、過去の会話にあるURL、端末内の認証ファイルはコピーしていません。
- テスト中のチーム・氏名は合成データ。ドキュメントの画面も合成データから新たに撮影します。3枚とも目視し、架空の走者A〜O・サンプルチームのみであることを確認済みです。
- GitHub Actionsは手動・mainのみ。外部PRはテストのみ。Production SecretsをPRに渡しません。実デプロイ接続とEnvironment保護は未設定です。
- アプリのソース・機能・スプシ・スクリプトプロパティは公開整備のために変更しません。GASへはpushしていません。

## Automated checks

`npm test` と `npm run security:scan` を実行します。scannerは作業ツリーの機密ファイル名と一般的な秘密パターンを検査し、Gitがある場合は到達不能を含むローカルの全blobも検査します。検出時は場所・ルール名のみ表示し、値は表示しません。実名の完全検出や全ての認証形式の検出は保証しません。

`.gitignore` は認証・ID設定・本番マニフェスト・実データ・動画・バックアップ・OSファイルを除外します。すでに追跡されたファイルには効かないため、公開直前に `git ls-files` と全履歴検査を確認してください。

## Publication decision

**現時点：公開保留。** ソースの検査結果だけで本番接続済みや公開承認済みとは扱いません。MITライセンスの権利者・採用承認、接続対象の照合、OAuthとEnvironment Secrets、保護ルール、テスト用GASでの試験が残っています。ソースのみを先に公開する場合でも、権利確認と最終画像／履歴検査は必要です。

Repository preparation and local tests are separate from production verification. No live deployment has been performed; do not claim that the current public URL has been tested after a GitHub deployment.

## Dependency audit

固定した公式clasp 3.4.1のnpm監査では、high 2件・moderate 6件（推移的な影響を含む）が報告されています。zod、glob等に由来し、安易なメジャーバージョンoverrideやclaspのダウングレードは行っていません。claspは開発・デプロイ用であり、GASへアップロードされません。依存関係の残存リスクを解消・評価するまで本番有効化と無条件の安全宣言は保留します。

## Completed checks

- ローカルテスト19本成功（既存の速報分秒表示に合わせて古いテスト期待値を更新）。
- ソースの秘密パターン検査成功。削除済みの秘密がGit履歴に残るケースも合成データで検出するテストを追加。
- 秘密情報が未設定のデプロイはネットワーク接続前に停止。
- アプリ本体Code.gs・Index.htmlは公開準備前と同一。既存GAS・スプシへの更新なし。

## GitHub staging

非公開の `quirune/ekiden-gas` に初回コミットを保存しました。元フォルダには履歴がなかったため、新規履歴から開始しています。`PRODUCTION_DEPLOY_ENABLED=false`、Actions既定権限はread、Secretsは未登録です。現在のプランではprivateリポジトリのEnvironment必須承認者はHTTP 422、mainブランチ保護はHTTP 403で設定できませんでした。Public化後に保護を設定してから有効化してください。保護設定済みとは扱いません。
