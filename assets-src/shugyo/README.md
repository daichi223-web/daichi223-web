# 修行の道の絵（2026-12-20）

原本をこのフォルダに置き、`python -X utf8 assets-src/shugyo/build.py` で `public/shugyo/*.webp` を作る。どの段にどの絵を出すかは `src/lib/shugyoArt.ts`。
衣と袈裟の色は段の違いが見て分かるように決めたもので、史料では確かめていない。

| 名前 | 中身 | 出どころ |
|---|---|---|
| so-1 | 出家・受戒（1〜2段） | Canva https://www.canva.com/M/MAHeMSv95w4 （兼好法師の絵 MAHbN35Dr_w を画風の参照に。大きい版＝デザイン DAHePJ59Hyc の2ページ目を、顔の大きさがそろうように切り出した） |
| so-2 | 僧の位（3〜6段） | Canva https://www.canva.com/M/MAHeMWfijiw （so-1 を画風の参照に。大きい版＝デザイン DAHePI7V1r0 の2ページ目を、顔の大きさがそろうように切り出した） |
| so-3 | 寺の役・法会の講師（7〜10段） | Canva https://www.canva.com/M/MAHeMv2HiSA （so-1 を画風の参照に。大きい版＝デザイン DAHePOfV3vY の2ページ目） |
| so-4 | 僧綱（11〜15段） | Canva https://www.canva.com/M/MAHeNPgIlu4 （so-1 を画風の参照に。大きい版＝デザイン DAHePV4eumc の2ページ目。端の白い線を除いた） |
| so-5 | 寺の長（16段） | Canva https://www.canva.com/M/MAHeNdozBcg （so-1 を画風の参照に。大きい版＝デザイン DAHePd2dg54 の2ページ目を、顔の大きさがそろうように切り出した） |
| gyo-ango | 修行・安居 | Canva https://www.canva.com/M/MAHeNlpWAGk （昼の山を画風の参照に。大きい版＝デザイン DAHeO9YjXw4 で正方形に描き直されたものを 16:9 に切り出した） |
| gyo-ryugi | 修行・竪義 | Canva https://www.canva.com/M/MAHeODeW0jE （昼の山を画風の参照に。大きい版＝デザイン DAHeO9YjXw4 で正方形に描き直されたものを 16:9 に切り出した） |
| gyo-dokkyo | 修行・読経 | Canva https://www.canva.com/M/MAHeOxhjXm4 （昼の山を画風の参照に。巻物が折れて見えた1枚目 MAHeOVf1Ckk は作り直した。大きい版＝デザイン DAHePC0PpbQ の2ページ目） |
| gyo-shakyo | 修行・写経 | Canva https://www.canva.com/M/MAHeOmSuOFo （昼の山を画風の参照に。大きい版＝デザイン DAHeO9YjXw4 で正方形に描き直されたものを 16:9 に切り出した） |
| yama-hiru | 山・昼（朝と夕は色を重ねる） | Canva https://www.canva.com/M/MAHeMC1XOQ4 （960×1200。デザイン DAHeM3KKAp8 の2ページ目を書き出した） |
| yama-yoru | 山・夜 | Canva https://www.canva.com/M/MAHeOyeo3fs （昼の山を夜に描き直した。960×1200。デザイン DAHeOzIUXM4 の2ページ目を書き出した。画面の上の端で切れる三日月は空の色で消し、月と星は `ShugyoParts.tsx` で描く） |
