export const screen = `
varying vec2 v;
void main(){v=uv;gl_Position=vec4(position.xy*2.,0.,1.);}`;
const noise = `
float hash(vec2 p){
 vec3 q=fract(vec3(p.xyx)*.1031);
 q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){
 vec2 f=fract(p),i=floor(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);
}
`;
export const paper =
  `
uniform sampler2D art;
uniform float time;
varying vec2 v;
varying vec3 n;
` +
  noise +
  `
void main(){
 float h=v.y;
 float fold=abs(fract(v.x*16.+.5)-.5);
 float fibre=noise(v*vec2(320.,10.))-.5;
 float wrinkle=noise(v*vec2(80.,21.)+fibre*.2)-.5;
 float grain=hash(floor(v*vec2(1550.,850.)));
 float seam=smoothstep(0.,.035,fold);
 float rib=abs(fract(h*28.+wrinkle*.15)-.5);
 float face=abs(normalize(n).z);
 float flame=1.+.035*sin(time*5.)+.024*sin(time*11.);
 float light=pow(1.-h,1.35)*flame*(.26+.74*face);
 vec3 c=mix(vec3(.58,.043,.004),vec3(2.8,.66,.033),smoothstep(0.,.58,light));
 c+=vec3(3.,2.,.53)*smoothstep(.42,1.,light);
 c*=.65+.35*face;
 c*=.84+.14*seam+.09*fold+.14*fibre+.29*wrinkle+.15*grain-.09*(1.-smoothstep(0.,.12,rib));
 vec3 printColor=texture2D(art,v).rgb;
 c*=mix(vec3(.016),pow(printColor,vec3(2.1)),.99);
 if(h<.023||h>.985)c=vec3(.095,.018,.004)*(.35+face);
 gl_FragColor=vec4(c,1.);
}`;
export const floatVert = `
attribute vec4 seed;
uniform float time,wind,aspect;
varying vec2 v;
varying float power;
void main(){
 float t=time*seed.w;
 vec2 p=vec2(seed.x+.012*sin(t)+wind*seed.z*2.,.24+mod(seed.y+t*.025,.82));
 float a=.18*sin(seed.y*273.+t)-wind*.35;
 vec2 q=mat2(cos(a),sin(a),-sin(a),cos(a))*position.xy*seed.z;
 gl_Position=vec4((p+q/vec2(aspect,1.)-.5)*2.,0.,1.);
 v=position.xy*6.;
 power=(.73+.22*cos(t*6.+seed.x*76.))*(1.-.92*smoothstep(.86,.97,p.y));
 if(aspect<.95)power*=1.-.94*smoothstep(.71,.81,p.y);
 else power*=.12+.88*smoothstep(.29,.48,p.x+abs(p.y-.568)*.38);
}`;
export const floatFrag = `
varying vec2 v;
varying float power;
void main(){
 float d=length(v);
 vec2 b=abs(v)-vec2(.29+.06*v.y,.42);
 float body=1.-smoothstep(-.06,.08,length(max(b,0.))-.05);
 vec3 c=vec3(1.,.21,.025)*(.65*exp(-d*2.1)+.093*exp(-d*.99));
 c+=body*mix(vec3(4.,1.75,.26),vec3(.85,.072,.005),smoothstep(-.38,.42,v.y));
 gl_FragColor=vec4(c*power,1.);
}`;
const safe = `
vec3 safe(sampler2D tex,vec2 p){
 vec3 c=texture2D(tex,p).rgb;
 return c.r+c.g+c.b<1e4?min(c,vec3(24.)):vec3(0.);
}
`;
export const blur =
  safe +
  `
uniform sampler2D src;
uniform vec2 pixel;
varying vec2 v;
void main(){
 vec2 o=pixel;
 vec3 c=safe(src,v+o)+safe(src,v-o)+safe(src,v+vec2(o.x,-o.y))+safe(src,v+vec2(-o.x,o.y));
 gl_FragColor=vec4(c*.25,1.);
}`;
export const lake =
  noise +
  safe +
  `
uniform sampler2D src,soft,haze;
uniform float time,wind,aspect;
varying vec2 v;
vec3 aces(vec3 x){return clamp(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14),0.,1.);}
void main(){
 vec2 p=v;
 float depth=.238-v.y;
 float wave=0.;
 if(depth>0.){
 vec2 q=vec2(v.x*aspect*80.,180./(.46+depth));
 wave=noise(q+vec2(time*.52,time*1.2))-.5;
 wave+=.55*(noise(q*2.6-time*.8)-.5);
 p.y=.238+abs(depth*1.35+wave*(.028+depth*1.45));
 p.x+=wave*(.012+depth*.17)*(1.+abs(wind));
 }
 vec3 c=safe(src,p)+.134*safe(soft,p)+.155*safe(haze,p);
 if(depth>0.) c=c*vec3(.37,.46,.56)*(.73+wave)+vec3(.003,.007,.012)*(wave+.6);
 c*=1.-.53*smoothstep(.32,.74,length(v-.5));
 c=aces(c);
 c*=.13+.87*smoothstep(-.05,.205,v.y);
 if(aspect>=.95)c*=.53+.47*smoothstep(.07,.51,v.x);
 else c*=.63+.37*smoothstep(.1,.35,v.y);
 c=mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(vec3(.0031308),c));
 gl_FragColor=vec4(c+(hash(gl_FragCoord.xy)-.5)*.0078,1.);
}`;
