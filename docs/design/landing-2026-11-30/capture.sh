#!/bin/bash
# capture.sh <version> <round>
V=$1; R=critic/$2; U=http://127.0.0.1:8123/$V.html; S=/root/.claude/skills/unreasonable-craft/scripts/web-frames.mjs
export CHROME_PATH=/opt/pw-browsers/chromium
rm -rf $R; mkdir -p $R
node $S $U --scale 1 --wait 4000 --out $R/stills >/dev/null 2>&1
node $S $U --widths 390,1440 --scheme dark --scale 1 --wait 4000 --out $R/dark >/dev/null 2>&1
node $S $U --widths 390,1440 --scale 1 --wait 4000 --full --out $R/full >/dev/null 2>&1
node $S $U --widths 390,1440 --scale 1 --wait 2500 --before 'document.querySelector(".ticket .open").click()' --out $R/sheet >/dev/null 2>&1
node $S $U --widths 390,1440 --scale 1 --wait 2500 --before 'document.querySelector("#tw-btn").click()' --out $R/tweaks >/dev/null 2>&1
node $S $U --widths 1440 --scale 1 --wait 3000 --before 'document.querySelectorAll("#labels .tape").forEach(t=>t.click())' --out $R/empty >/dev/null 2>&1
node $S $U --widths 1440 --scale 1 --wait 2500 --before 'const i=document.querySelector("#add");i.focus();i.value="spinch";i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}));i.value="lent";i.dispatchEvent(new Event("input"));i.focus()' --out $R/typo >/dev/null 2>&1
node $S $U --widths 1440 --scale 1 --motion 2000 --fps 20 --trigger load --clip 560,0,880,900 --cols 8 --tile 240 --out $R/motion-entrance >/dev/null 2>&1
node $S $U --widths 1440 --scale 1 --wait 3500 --motion 1400 --fps 20 --trigger 'js:const i=document.querySelector("#add");i.value="lentils, chili powder, cilantro";i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true}))' --clip 600,200,840,700 --cols 7 --tile 260 --out $R/motion-rerank >/dev/null 2>&1
node $S $U --widths 1440 --scale 1 --wait 3500 --motion 1600 --fps 20 --trigger 'js:document.querySelector(".ticket [data-got]").click();setTimeout(()=>document.querySelector(".ticket [data-got]").click(),500)' --clip 560,0,880,900 --cols 8 --tile 240 --out $R/motion-ready >/dev/null 2>&1
node $S $U --widths 390,1440 --scale 1 --wait 5000 --before 'document.querySelector(".ticket [data-got]").click();setTimeout(()=>document.querySelector(".ticket [data-got]").click(),300)' --out $R/ready >/dev/null 2>&1
node $S $U --widths 390 --scale 1 --wait 3000 --reduced-motion --out $R/reduced >/dev/null 2>&1
grep -hv "GPU stall\|GL Driver" $R/*/console.txt | sort | uniq -c
node -e "
const sharp=require('/root/.claude/skills/unreasonable-craft/scripts/node_modules/sharp');
(async()=>{for (const f of ['$R/full/1440-light.png','$R/full/390-light.png']) {const m=await sharp(f).metadata(); const step=m.width>1000?1300:1700; const n=Math.ceil(m.height/step); for(let i=0;i<n;i++){const h=Math.min(step,m.height-i*step); await sharp(f).extract({left:0,top:i*step,width:m.width,height:h}).toFile(f.replace('.png','-part'+(i+1)+'.png'))} console.log(f,m.width,m.height,n)}})()"
