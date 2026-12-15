// The glazed tile wall, shared by the front page (landing/engine.js) and the
// app pages (components/TileWall.tsx) so both stand in front of the same wall.
// Uniforms, all in CSS pixels of the viewport: uL lights (x, y, power,
// radius), uT text boxes the glaze calms under (cx, cy, half w, half h), uB
// paper that casts a shadow (same, with its angle in uA), uWall the colour,
// uDark 1 after dark, uNightA..uNightB the page-space band where the wall's
// own lights go out.
export const WALL_VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
export const WALL_FS = `precision highp float;
  uniform vec2 uRes;uniform float uDpr,uScroll,uNightA,uNightB,uGrain,uDark;uniform vec3 uWall,uLC;
  uniform vec4 uL[6];uniform int uNL;uniform float uKnee,uDusk;uniform vec4 uT[8];uniform int uNT;uniform vec4 uB[14];uniform float uA[14];uniform int uNB;
  float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
  float sdBox(vec2 p,vec2 b){vec2 d=abs(p)-b;return length(max(d,0.))+min(max(d.x,d.y),0.);}
  void main(){
    vec2 fr=vec2(gl_FragCoord.x,uRes.y*uDpr-gl_FragCoord.y)/uDpr;
    vec2 pg=fr+vec2(0.,uScroll);
    float T=144.;vec2 c=floor(pg/T);vec2 f=pg-c*T;
    float tone=h(c)-.5;
    float ed=min(min(f.x,T-f.x),min(f.y,T-f.y));
    float grout=1.-smoothstep(1.4,3.2,ed);
    // glazed face: a pillowed tile (glaze pools thicker at the centre), rounded bevel
    // crazing: a fine crackle in the glaze (cell edges of a jittered grid)
    vec2 cp=pg/23.;vec2 ci=floor(cp);float d1=9.,d2=9.;
    for(int yy=-1;yy<=1;yy++)for(int xx=-1;xx<=1;xx++){vec2 g=vec2(float(xx),float(yy));vec2 o=vec2(h(ci+g),h(ci+g+3.7));float dd=length(g+o-fract(cp));if(dd<d1){d2=d1;d1=dd;}else if(dd<d2)d2=dd;}
    float crack=(1.-smoothstep(.0,.045,d2-d1))*smoothstep(10.,16.,ed);
    vec3 n=vec3(0.,0.,1.);
    float bw=9.;
    n.x+=-pow(1.-clamp(f.x/bw,0.,1.),2.)*.9+pow(1.-clamp((T-f.x)/bw,0.,1.),2.)*.9;
    n.y+=-pow(1.-clamp(f.y/bw,0.,1.),2.)*.9+pow(1.-clamp((T-f.y)/bw,0.,1.),2.)*.9;
    n=normalize(n);
    float nf=clamp((pg.y-uNightA)/max(1.,uNightB-uNightA),0.,1.);
    float prox=0.;
    for(int i=0;i<6;i++){ if(i>=uNL)break; vec2 dl=uL[i].xy-fr; prox=max(prox,exp(-dot(dl,dl)/(uL[i].w*uL[i].w*.9))); }
    float nk=smoothstep(0.,uKnee,nf)*.68+nf*.32;
    float night=max(clamp(nk-prox*.3,0.,1.),uDark);
    // text sits on paper-smooth glaze: grout and glints fade under copy
    float calm=0.;
    for(int k=0;k<8;k++){ if(k>=uNT)break; vec4 R=uT[k]; vec2 dq=abs(fr-R.xy)-R.zw; calm=max(calm,1.-smoothstep(0.,26.,max(dq.x,dq.y))); }
    float amb=mix(mix(.5,.24,uDusk),.2,night);
    vec3 base=uWall*(1.+tone*.08);
    vec3 col=base*amb*(.9+.1*n.z);
    // the glaze mirrors the ceiling: a soft bright band near each tile's top
    float refl0=smoothstep(.0,.25,f.y/T)*(1.-smoothstep(.25,.6,f.y/T));
    float refl=refl0;col+=vec3(1.,.93,.85)*refl*mix(.05,.035,night)*n.z;
    float glow=0.;
    for(int i=0;i<6;i++){ if(i>=uNL)break;
      vec4 L=uL[i];vec2 d=L.xy-fr;float r=L.w;vec2 dc=vec2(d.x*mix(1.,1.7,uDusk),d.y*(d.y>0.?1.5:1.));float dd=dot(dc,dc);
      float a=L.z*(.6*exp(-dd/(r*r))+.4/(1.+dd/(r*r)*3.));glow+=a;
      vec3 ld=normalize(vec3(d,150.));
      float df=max(dot(n,ld),0.);
      vec3 hv=normalize(ld+vec3(0.,0.,1.));
      float nh=max(dot(n,hv),0.);
      float sp=(pow(nh,320.)*2.2+pow(nh,40.)*.14)*L.z*exp(-dd/(r*r*1.4));
      col+=uLC*a*df*mix(mix(.95,1.25,uDusk),1.2,night)*(base*1.25+mix(.08,.15,night))+vec3(1.,.95,.86)*sp*(1.-calm*.85);
    }
    float sh=0.;
    for(int j=0;j<14;j++){ if(j>=uNB)break;
      vec4 B=uB[j];vec2 lp=vec2(B.x,B.y-600.);float best=1e9;
      for(int i=0;i<6;i++){ if(i>=uNL)break; vec2 dd=B.xy-uL[i].xy; float q2=dot(dd,dd); if(q2<best){best=q2;lp=uL[i].xy;} }
      vec2 dir=B.xy-lp;float dl=length(dir);dir=dl>1.?dir/dl:vec2(0.,1.);
      vec2 o=dir*clamp(dl*.05,8.,26.)+vec2(0.,10.);
      vec2 p=fr-B.xy-o;float ca=cos(-uA[j]),sa=sin(-uA[j]);p=vec2(ca*p.x-sa*p.y,sa*p.x+ca*p.y);
      float s=sdBox(p,B.zw-4.);
      sh=max(sh,1.-smoothstep(-10.,22.,s));
    }
    col*=1.-sh*mix(.34,.5,night);
    col*=1.-grout*mix(.16,.32,night)*(1.-calm*.8);
    col*=1.-crack*.07*(1.-calm);
    col+=crack*.05*(1.-calm)*clamp(glow*1.4,0.,1.);
    vec2 gp=floor(fr*uDpr);
    col+=(h(gp*.37+vec2(13.1,7.7))-.5)*uGrain*.018;
    gl_FragColor=vec4(col,1.);
  }`
