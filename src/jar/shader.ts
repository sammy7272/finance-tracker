/**
 * One jar, drawn on a single quad.
 *
 * The glass outline is ray-marched because of its shoulder and lip. Everything inside it (the dust,
 * its layers, the gap around a lifted layer) is solved analytically, which keeps the cost per pixel low
 * enough for integrated graphics.
 */
export const MAX_LAYERS = 16;

/** Shared with the picking code in geometry.ts, so what you point at is what you see. */
export const JAR = {
  floor: 0.17,
  brim: 2.32,
  dustRadius: 0.93,
  target: 1.5,
  distance: 10,
  viewHeight: 3.62,
} as const;

export const vertex = `#version 300 es
in vec2 a; out vec2 uv; void main(){ uv=a; gl_Position=vec4(a,0.,1.); }`;

const f = (n: number) => n.toFixed(4);

export const fragment = `#version 300 es
precision highp float;
in vec2 uv; out vec4 frag;
uniform vec2 uSize;            // device pixels
uniform float uYaw, uPitch;
uniform int uCount;
uniform vec3 uSpan[${MAX_LAYERS}];     // base, top, offset, in world units above the floor
uniform vec3 uColor[${MAX_LAYERS}];    // linear rgb
uniform float uTop;            // height of the whole pile, offsets included
uniform float uLifted;         // 0 when nothing is being held apart
uniform float uPour; uniform vec3 uPourColor; uniform float uTime;
uniform float uGrain;          // grain size in world units
uniform sampler2D uScale; uniform float uScaleOn;
uniform float uRing; uniform vec3 uRingColor;   // budget line, height above the floor; below zero hides it

const float FLOOR=${f(JAR.floor)}, RD=${f(JAR.dustRadius)};

float ring(float y,float w){ return uRing<0.?0.:smoothstep(.0085+w,.0085-w*.5,abs(y-FLOOR-uRing)); }

float hash(vec2 p){ vec3 q=fract(vec3(p.xyx)*.1031); q+=dot(q,q.yzx+33.33); return fract((q.x+q.y)*q.z); }
float vnoise(vec2 p){ vec2 i=floor(p),u=fract(p); u=u*u*(3.-2.*u);
  return mix(mix(hash(i),hash(i+vec2(1,0)),u.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x),u.y); }

float rbox(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return length(max(q,0.))+min(max(q.x,q.y),0.)-r; }
float smin(float a,float b,float k){ float h=max(k-abs(a-b),0.)/k; return min(a,b)-h*h*k*.25; }
float shell(vec3 p){
  vec2 q=vec2(length(p.xz),p.y);
  float body=rbox(q-vec2(0.,1.31),vec2(1.,1.31),.27);
  float neck=rbox(q-vec2(0.,2.70),vec2(.77,.22),.03);
  return smin(smin(body,neck,.2),length(q-vec2(.782,2.905))-.050,.035);
}
vec3 shellNormal(vec3 p){ vec2 e=vec2(.0012,-.0012);
  return normalize(e.xyy*shell(p+e.xyy)+e.yyx*shell(p+e.yyx)+e.yxy*shell(p+e.yxy)+e.xxx*shell(p+e.xxx)); }

// A quiet studio: tall window on the left, thin strip on the right, dusty floor bounce.
vec3 studio(vec3 d){
  float az=atan(d.x,d.z), el=d.y;
  vec3 c=mix(vec3(.50,.42,.36),vec3(1.,.96,.92),smoothstep(-.5,.7,el));
  float win=smoothstep(.17,.09,abs(az+1.72))*smoothstep(.62,.48,abs(el-.08));
  win*=1.-.85*smoothstep(.022,.010,abs(el-.10));                      // glazing bar
  float strip=smoothstep(.06,.02,abs(az-2.06))*smoothstep(.75,.35,abs(el));
  float top=smoothstep(.72,.95,el);
  return c+vec3(1.,.985,.96)*(win*13.+strip*7.+top*1.6);
}

// Bends the layer boundaries. Applied to the sample point, so every boundary stays consistent with its neighbour.
float bend(float a,float y){ return .016*sin(a*2.+y*3.1)+.011*sin(a*3.-y*5.3+1.7)+.005*sin(a*7.+y*2.2+.6); }

vec3 dustColor(float y,float a,float fade,out int layer){
  vec2 q=vec2(a*RD,y)/uGrain;
  float g=hash(floor(q));
  float yy=y+(g-.5)*uGrain*3.2+(vnoise(q*.16)-.5)*uGrain*2.6; layer=-1; float best=1e3;
  for(int i=0;i<uCount;i++){
    float d=max(uSpan[i].x+uSpan[i].z-yy,yy-uSpan[i].y-uSpan[i].z);
    if(d<best){ best=d; layer=i; }
  }
  vec3 c=uColor[max(layer,0)];
  float drift=vnoise(vec2(a*3.2,y*9.+float(layer)*9.))-.5;
  c*=1.+(g-.5)*.15*fade+drift*.15;
  vec2 cell=q/3.4, id=floor(cell); float h=hash(id+71.);
  vec2 o=vec2(hash(id+3.),hash(id+5.))*.5+.25; float dotm=smoothstep(.34,.12,length(fract(cell)-o))*fade;
  c*=1.-.34*dotm*step(.90,h); c+=(.10+c*.25)*dotm*step(h,.07);
  return c;
}
bool inPile(float y){
  if(uLifted<.004) return y<uTop;
  for(int i=0;i<uCount;i++) if(y>=uSpan[i].x+uSpan[i].z-.0005&&y<=uSpan[i].y+uSpan[i].z) return true;
  return false;
}
// Height above the surface of the pile that tops out at s. Its rim follows the layers' waves; the very top is a soft heap.
float above(vec3 S,float s,bool heap){ float rr=length(S.xz)/RD;
  return S.y-FLOOR-s+bend(atan(S.x,S.z)+uYaw,s)*rr-(heap?(1.-rr*rr)*(.055+.04*(vnoise(S.xz*3.+uYaw)-.5)):0.); }
float surfaceBelow(float y,out vec3 c){ float s=-1.; c=vec3(0.);
  for(int i=0;i<uCount;i++){ float t=uSpan[i].y+uSpan[i].z; if(t<=y&&t>s&&uSpan[i].y>uSpan[i].x+.0002){ s=t; c=uColor[i]; } }
  return s; }

void main(){
  float k=${f(JAR.viewHeight)}*.5, F=${f(JAR.distance)};
  vec2 p=uv*vec2(uSize.x/uSize.y,1.)*k;
  float cp=cos(uPitch), sp=sin(uPitch);
  vec3 ro=vec3(0.,${f(JAR.target)}+F*sp,F*cp), fw=vec3(0.,-sp,-cp), up=vec3(0.,cp,-sp);
  vec3 rd=normalize(fw*F+vec3(1,0,0)*p.x+up*p.y);
  float px=2.*k/uSize.y/F;

  // Skip everything outside the jar's bounding cylinder.
  float A=dot(rd.xz,rd.xz), B=dot(ro.xz,rd.xz), C=dot(ro.xz,ro.xz)-1.06;
  float disc=B*B-A*C; if(disc<0.){ frag=vec4(0.); return; }
  float sq=sqrt(disc), t=(-B-sq)/A, tEnd=(-B+sq)/A;

  float near=1e3, tn=t; bool hit=false;
  for(int i=0;i<56;i++){
    float d=shell(ro+rd*t); float cone=d/(t*px);
    if(cone<near){ near=cone; tn=t; }
    if(d<.0009){ hit=true; break; }
    t+=d*.96; if(t>tEnd) break;
  }
  float cover=hit?1.:clamp(1.-near,0.,1.); if(cover<=0.){ frag=vec4(0.); return; }
  if(!hit) t=tn;
  vec3 P=ro+rd*t, N=shellNormal(P);
  float r0=length(P.xz);
  bool mouth=P.y>2.86&&r0<.735;                                       // looking down through the opening
  float ci=clamp(dot(-rd,N),0.,1.), edge=1.-ci;

  vec3 ri=mouth?rd:normalize(mix(rd,refract(rd,N,1./1.22),.9));
  vec3 col=vec3(0.); float alpha=0., depth=1e3;

  // Dust: where does the ray meet the inner wall, and what is there?
  float a=dot(ri.xz,ri.xz), b=dot(P.xz,ri.xz);
  float rad=RD; float ti=0.; vec3 Q=P; bool inside=true;
  for(int i=0;i<3;i++){
    float c=dot(P.xz,P.xz)-rad*rad, dd=b*b-a*c;
    if(dd<0.){ inside=false; break; }
    ti=c>0.?(-b-sqrt(dd))/a:0.; Q=P+ri*ti;
    float lo=clamp((FLOOR+.2-Q.y)/.2,0.,1.); rad=RD-.2*(1.-sqrt(1.-lo*lo));   // rounded inner corner
  }
  vec3 key=normalize(vec3(-.58,.52,.62));
  if(inside&&uCount>0&&uTop>.001){
    float an=atan(Q.x,Q.z)+uYaw, y=Q.y-FLOOR, yb=y+bend(an,y); int layer;
    if(!mouth&&y>=0.&&inPile(yb)){
      vec3 n=normalize(vec3(Q.x,0.,Q.z)); float fade=smoothstep(.15,.6,n.z);
      col=dustColor(yb,an,fade,layer);
      float lit=.60+.52*max(dot(n,key),0.)+.10*n.z;
      lit*=mix(.80,1.,smoothstep(0.,.16,y)); lit*=1.-.24*smoothstep(.07,.0,uTop-yb)*step(uLifted,.004);
      col*=lit; alpha=1.; depth=ti;
    } else if(ri.y<-.001){
      vec3 sc; float s=surfaceBelow(mouth?1e3:yb+.0005,sc);
      if(s>0.){
        // Above the surface at the near wall and below it at the far one means it is crossed in between.
        bool heap=s>uTop-.001; float t0=mouth?0.:ti, t1=(-b+sqrt(max(b*b-a*(dot(P.xz,P.xz)-RD*RD),0.)))/a;
        float g0=max(above(P+ri*t0,s,heap),1e-4), g1=above(P+ri*t1,s,heap), rim=clamp(.5-g1/(px*t),0.,1.);
        if(rim>0.){
          float ts=t1;
          if(g1<0.) for(int i=0;i<6;i++){
            ts=mix(t0,t1,clamp(g0/(g0-g1),.08,.92)); float gm=above(P+ri*ts,s,heap);
            if(gm>0.){ t0=ts; g0=gm; } else { t1=ts; g1=min(gm,-1e-5); }
          }
          vec3 S=P+ri*ts; float rr=length(S.xz)/RD;
          vec2 g=S.xz/uGrain; float cs=cos(uYaw), sn=sin(uYaw); g=mat2(cs,sn,-sn,cs)*g;
          float gr=hash(floor(g)); col=sc*(1.+(gr-.5)*.13+(vnoise(g*.05)-.5)*.14);
          vec3 n=normalize(vec3(S.x*.16+(vnoise(g*.16)-.5)*.35,1.,S.z*.16+(vnoise(g*.16+9.)-.5)*.35));
          // The top is paler than the wall and brightest along its front edge, so the height to read against
          // the scale stands out and a thin top layer doesn't pass for a thick one.
          float front=smoothstep(-.3,.8,S.z/RD), edgeOn=smoothstep(.72,1.,rr);
          col=mix(col,vec3(.86,.77,.70),heap?.30:.16);
          col*=(.70+.50*max(dot(n,key),0.))*(1.-edgeOn*mix(.26,-.14,front))*(heap?1.:.86);
          alpha=rim; depth=ts;
        }
      }
    }
  }

  if(alpha>0.){ float l=dot(col,vec3(.30,.56,.14)); col=mix(col,l*vec3(1.09,.985,.90),.17)*.95+vec3(.020,.017,.015); }

  // The pour: a thin falling stream and a little puff where it lands.
  if(uPour>.002){
    float land=FLOOR+uTop+.05, tm=-b/a; vec3 S=P+ri*tm; float w=.034*(.55+.45*uPour), rr=length(S.xz);
    if(tm>0.&&S.y>land&&(tm<depth||alpha<.5)){
      float fall=S.y*24.+uTime*62.; float n=vnoise(vec2(S.x*60.,fall))*.6+hash(floor(vec2(S.x/uGrain,S.y/uGrain+uTime*900.)))*.4;
      float al=smoothstep(w,w*.35,rr+(n-.5)*w*.9)*smoothstep(.10,.42,n)*uPour;
      col=mix(col,uPourColor*(.82+.36*n),al); alpha=max(alpha,al);
    }
    vec2 q=vec2(rr,(S.y-land)*2.4); float puff=exp(-dot(q,q)*11.)*uPour*.60*(.45+.55*vnoise(S.xy*15.+uTime*3.));
    if(S.y>land-.02){ col=mix(col,uPourColor*1.1,puff); alpha=max(alpha,puff); }
  }

  // Thick base: picks up the colour of the layer that rests on it.
  float base=mouth?0.:smoothstep(FLOOR+.03,FLOOR-.035,Q.y);
  if(base>0.){
    vec3 tint=uCount>0&&uTop>.001?uColor[0]:vec3(.62,.55,.49);
    for(int i=0;i<uCount;i++) if(uSpan[i].x<.002&&uSpan[i].y>.002) tint=uColor[i];
    float an=atan(P.x,P.z), g=.5+.5*sin(an*5.+P.y*20.);
    vec3 bc=tint*mix(.46,.80,smoothstep(.02,.15,P.y))+vec3(.55,.52,.49)*pow(g,5.)*.30;
    col=mix(col,bc,base); alpha=max(alpha,base*(uTop>.001?.90:.42));
  }

  // Empty glass: faint body, plus the far wall catching the same window.
  if(alpha<1.){
    float c3=dot(P.xz,P.xz)-RD*RD, dd=b*b-a*c3; vec3 back=vec3(0.); float ba=.045, br=0.;
    if(dd>0.){ vec3 S=P+ri*((-b+sqrt(dd))/a); vec3 nb=normalize(vec3(-S.x,0.,-S.z)); vec3 e=studio(reflect(ri,nb)); back=e*.026; ba+=dot(back,vec3(.33)); br=ring(S.y,px*t); }
    vec3 g=vec3(.97,.95,.93)*.045+back; col=col*alpha+g*(1.-alpha); float back2=(1.-alpha)*br*.42; alpha=alpha+(1.-alpha)*clamp(ba,0.,1.); col=mix(col,uRingColor,back2); alpha=max(alpha,back2);
  } 
  // Etched scale, printed on the outside of the glass so it turns with the jar.
  if(uScaleOn>0.&&!mouth&&r0>.97){
    vec2 s=vec2((atan(P.x,P.z)+uYaw*.5+.56)/.80,(P.y-FLOOR)/${f(JAR.brim - JAR.floor)});
    if(s.x>0.&&s.x<1.&&s.y>-.05&&s.y<1.05){ float m=texture(uScale,vec2(s.x,(s.y+.05)/1.1)).a*uScaleOn;
      col=mix(col,vec3(1.,.985,.965),m*.86); alpha=max(alpha,m*.86); }
  }

  // Front surface of the glass.
  if(!mouth){
    float rg=ring(P.y,px*t)*step(.97,r0); col=mix(col,uRingColor,rg*.94); alpha=max(alpha,rg*.94);
    float fr=.04+.96*pow(edge,5.);
    vec3 re=studio(reflect(rd,N))*fr;
    float wall=smoothstep(.50,.96,edge);                               // looking along the glass, not through it
    col*=1.-.42*wall; alpha=max(alpha,wall*.40);
    float lineIn=exp(-pow((edge-.60)/.085,2.));
    re+=vec3(1.,.98,.95)*lineIn*(.13+.16*step(P.x,0.));
    float lip=smoothstep(2.74,2.84,P.y);
    re+=vec3(1.,.98,.95)*lip*(.05+.34*pow(max(dot(N,normalize(vec3(-.45,.8,.45))),0.),7.)); alpha=max(alpha,lip*.20);
    float ra=clamp(dot(re,vec3(.34)),0.,1.);
    col=col*(1.-ra*.55)+re; alpha=alpha+(1.-alpha)*ra;
  }
  col=clamp(col,0.,1.); alpha=clamp(alpha,0.,1.);
  vec3 s=mix(12.92*col,1.055*pow(col,vec3(1./2.4))-.055,step(.0031308,col));
  s=min(s,vec3(1.)); 
  frag=vec4(min(s,vec3(alpha))*cover+0.,alpha*cover);
}`;
