import * as T from 'three'
import { shader } from './common'

const fragment = /* glsl */ `
varying vec2 vUv;
uniform sampler2D uSky, uCourt;

vec3 scenery(vec2 p, float lod) {
  float width = clamp(uWidth, 1060., 2250.);
  vec2 q = vec2(p.x*width/uWidth,450.-p.y);
  float skyX = p.x+max(0.,268.-uWidth*.285);
  vec2 uvSky = vec2(0.5,1.)+vec2(skyX,-q.y)/vec2(2400.,560.) + uLook*.002;
  vec2 uvCourt = vec2(0.5,1.)+vec2(q.x,-q.y)/vec2(2400.,560.) + uLook*vec2(.006,.004);
  vec4 temple = textureLod(uCourt,uvCourt,lod);
  vec3 c = mix(textureLod(uSky,uvSky,lod).rgb,temple.rgb,temple.a);
  // Preserve the deep blues and warm, high-intensity lantern highlights.
  vec3 col=c*c*.48+c*.055;
  col+=pow(c,vec3(6.))*1.4;
  col+=vec3(.013,.018,.042)*exp(-sq((p.y+6.)/76.));
  return col;
}

vec3 terrace(vec2 p) {
  // Intersect each view ray with the stone plane, in courtyard coordinates.
  float depth = 202./(26.-p.y);
  vec2 stone=vec2(p.x*depth,1100.*(1.-depth))+vec2(16.*uLook.x,4.*uLook.y);
  vec2 grain=texture2D(uNoise,stone*.0015).rg-.5;
  vec2 n=texture2D(uNoise,stone*.0005).gr-.5;
  float gloss=noiseAt(stone*.00085);
  vec2 offset=grain*.84+n*.73;
  vec2 tile=stone/vec2(244.,187.)+offset*.009;
  tile.x+=floor(tile.y)*.5;
  vec2 seam=abs(fract(tile)-.5);
  float grout=smoothstep(.487,.498,max(seam.x,seam.y));
  vec2 reflection=vec2(p.x,-168.-p.y)+offset*vec2(41.,264.);
  vec3 col=scenery(reflection,3.25+gloss*1.5);
  col=col*(.12+gloss*.40)+vec3(.006,.008,.019)*(.9+grain.x+gloss);
  float hot = exp(-abs(p.x-uAim.x+offset.x*125.)/91.);
  float shade = .45+.55*noiseAt(stone*.003);
  float radius=length(stone);
  float flame=exp(-abs(p.x-uAim.x+offset.y*70.)/24.);
  float glint = sq(.58+offset.y+offset.x*.55);
  float power=(.75+.5*uCharge+uFlash)*(.93+.07*sin(6.*uTime));
  col+=uGold*(hot*.67+flame*.7)*glint*power*exp(-abs(p.y+177.)/189.);
  col+=uEdge*exp(-radius*.004)*.14;
  col*=1.-.81*grout;
  float weave=texture2D(uWeave,stone/818.+.5).r;
  float strength=.4*weave*shade*(1.-.5*grout);
  col=mix(col,col*.43+vec3(.19,.095,.027)*depth+uGold*(.36+hot+glint+uFlash),strength);
  float echo=radius-700.*sqrt(uAge);
  col+=uGold*exp(-abs(echo)*.049)*max(0.,1.-uAge)*.59;
  col+=vec3(.018,.024,.048)*exp(-sq((p.y+84.)/16.));
  if(uWidth>1000.) {
    float x=abs(p.x+uLook.x*22.8)-uWidth*.3776;
    float y=p.y+183.+uLook.y*8.68;
    col*=1.-.88*exp(-sq(x/68.)-sq(y/13.));
    float c=sq(.65+offset.x*.82+offset.y);
    float refl=exp(-abs(x+offset.y*51.)/29.-abs(y+104.)/91.)*c;
    float pool=aura(vec2(x/114.,y/44.))*(.41+.44*c);
    col+=vec3(1.,.259,.018)*(pool*.21+refl*1.3*smoothstep(0.,21.,-y))*(1.-.75*grout);
  }
  return col;
}

void main(){
  vec2 p=(vUv-.5)*vec2(uWidth,900.);
  vec2 q=(p-uAim)/uScale;
  float r=length(q);
  float a=atan(q.y,q.x);
  vec2 uv=p;
  float shock=max(0.,1.-uAge);
  vec2 delta=(p-uImpact)/uScale;
  float distanceToCast=length(delta);
  uv+=delta/(distanceToCast+1.)*exp(-sq((distanceToCast-(.86+uPower*.48)*518.*sqrt(uAge))/29.))*38.*shock;
  if(uSpell==3 || uSpell==5) {
    float radius=uSpell==3 ? 173. : 129.;
    float mass=exp(-abs(radius-r)*.018);
    vec2 warp=spin(mass*(.34+.16*sin(uFlow)))*q;
    uv+=uScale*(warp-q+warp*mass*(uSpell==3 ? .36 : -1.14));
  }
  vec3 c=uv.y < -81. ? terrace(uv) : scenery(uv,0.);
  c*=1.-.59*smoothstep(.3,.71,length(vUv-.5));
  float haze=exp(-sq(r/186.));
  c*=1.-.8*haze;
  c+=uEdge*haze*(.051+uCharge*.1+.28*uFlash);
  if(uSpell==3 && r<172.) {
    float cloud=noiseAt(spin(.26*uFlow+r*.004)*q/226.+uTime*.055);
    vec3 portal=vec3(.004,.002,.028)+uGold*pow(cloud,3.)*.52;
    portal+=uEdge*sq(r/179.)*(.32+cloud*.6);
    vec2 windowUV=vec2(.732,.40)+q*vec2(.0007,.0015);
    windowUV.x+=sin(q.y*.038+uFlow)*.004*cloud;
    vec4 building=textureLod(uCourt,windowUV,1.);
    float silhouette=building.a*(1.-smoothstep(95.,173.,r));
    portal=mix(portal,building.rgb*vec3(.37,.32,.67),.61*silhouette);
    c=mix(c,portal,.98);
  }
  if(uSpell==2){
    c*=.14+.86*smoothstep(111.,240.,r);
    c+=uGold*(.018*haze+2.*exp(-r*.099));
  }
  if(uSpell==5){
    float rad=124.+6.*sin(uFlow)+11.*uCharge;
    float d=r-rad;
    float fire=noiseAt(q*.003+vec2(sin(a-uFlow),cos(a-uFlow))*.19);
    c+=uGold*exp(-abs(d)*.031)*(.45+fire)+uEdge*fire*exp(-abs(d)*.011);
    c+=vec3(1.,.74,.22)*exp(-abs(d)*.28)*2.;
    c=mix(vec3(.0007,.00035,.0015)+uEdge*.022*pow(r/rad,9.),c,smoothstep(-4.,2.,d));
  }
  gl_FragColor=vec4(c,1.);
}
`
export function courtyard() {
  const mat = shader(
    `
    varying vec2 vUv;
    void main(){
      vUv=uv;
      gl_Position=vec4(position.xy,1.,1.);
    }
  `,
    fragment,
    { depthWrite: false, depthTest: false },
  )
  const bg = new T.Mesh(new T.PlaneGeometry(2, 2), mat)
  bg.renderOrder = -100
  bg.frustumCulled = false
  return bg
}
