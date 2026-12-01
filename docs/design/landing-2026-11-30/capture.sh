#!/bin/bash
# capture.sh <version> <round> : real-time stills/states, stitched full pages, motion sheets
V=$1; R=critic/$2; U=http://127.0.0.1:8123/$V.html; S=/root/.claude/skills/unreasonable-craft/scripts/web-frames.mjs
export CHROME_PATH=/opt/pw-browsers/chromium
mkdir -p $R/page
node shots.cjs $U $R
node stitch.cjs $U 1440 $R/page/1440-light.png
node stitch.cjs $U 390 $R/page/390-light.png
node $S $U --widths 1440 --scale 1 --motion 2000 --fps 20 --trigger load --clip 560,0,880,900 --cols 8 --tile 240 --out $R/motion-entrance >/dev/null 2>&1
node $S $U --widths 1440 --scale 1 --wait 3500 --motion 1400 --fps 20 --trigger 'js:const i=document.querySelector("#add");i.value="lentils, chili powder, cilantro";i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))' --clip 600,200,840,700 --cols 7 --tile 260 --out $R/motion-rerank >/dev/null 2>&1
node $S $U --widths 1440 --scale 1 --wait 3500 --motion 1600 --fps 20 --trigger 'js:document.querySelector(".ticket [data-got]").click();setTimeout(()=>document.querySelector(".ticket [data-got]").click(),500)' --clip 560,0,880,900 --cols 8 --tile 240 --out $R/motion-ready >/dev/null 2>&1
mkdir -p $R/scroll && node flipshots.cjs $U $R/scroll >/dev/null
node $S $U --widths 1440 --scale 1 --wait 3000 --motion 1200 --fps 20 --trigger 'js:scrollTo(0,document.querySelector(".closed-big").getBoundingClientRect().top+scrollY-480)' --cols 6 --tile 240 --out $R/motion-close >/dev/null 2>&1
