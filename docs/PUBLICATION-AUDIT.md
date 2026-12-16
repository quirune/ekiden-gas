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

**ソース公開可、本番接続は保留。** 利用者がMIT採用と公開準備の継続を承認。自動検査・全ローカルGit blob検査・合成画像の目視を再確認し、実データ・秘密情報を含まないソースを公開します。依存関係の指摘は下記の範囲で評価し、未解決事項として明示します。OAuth認証・本番IDの照合・Secrets登録・テスト用GASの検証は未完了で、本番デプロイは有効にしません。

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

## Dependency risk assessment for source publication

公式claspの固定バージョンは再確認時も3.4.1です。npm監査のhigh 2件・moderate 6件は開発用依存関係に限定され、GASへ配布されるCode.gs/Index.htmlには入りません。公開CIに本番Secretsはなく、外部入力を受けるclasp MCP/サーバーは起動しません。デプロイ用ディレクトリとglob対象は固定、依存関係のライフサイクルスクリプトも実行しません。この範囲でソース公開自体は妨げないと評価しますが、脆弱性が解消したとは扱いません。本番有効化前に修正版または実際の対象経路での影響評価を再確認してください。
