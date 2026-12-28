import React, { useEffect, useRef } from 'react';

const WALL_URL = '/assets/aistudio/wall_44706785.jpg';
const LEFT_HAND_URL = '/assets/aistudio/left-hand_f5addf91.webp';
const RIGHT_HAND_URL = '/assets/aistudio/right-hand_57dc3a3a.webp';
const STATUE_URL = '/assets/aistudio/statue_3e2d9bbc.png';
const LOGO_URL = '/assets/aistudio/logo_6757206e.jpg';
const WHATSAPP_URL =
  'https://wa.me/966558792598?text=Hello%2C%20I%E2%80%99m%20interested%20in%20working%20with%20you%20on%20an%20upcoming%20MUN%20conference%20or%20project.';

const PAGE_CSS = `
:root{--paper:#ece3d0;--ink:#2a1f1b;--green:#35603c;--gold:#d9ad55;--night:#140f0c;--serif:'Cormorant Garamond',Georgia,serif;--caps:'Cinzel',Georgia,serif}
*{box-sizing:border-box;margin:0;padding:0}
html:not(.is-portal-route){scroll-behavior:auto;background:var(--paper);overflow-x:clip}
html:not(.is-portal-route) body{background:var(--paper);color:var(--ink);font:500 21px/1.65 var(--serif);overflow-x:clip}
#root{font-family:var(--serif)}
.eyebrow{font:600 12px var(--caps);letter-spacing:.38em}
@media (prefers-reduced-motion:reduce){*,*::before,*::after{animation:none!important;transition:none!important}}

@keyframes float{50%{translate:0 -10px}}
@keyframes sway{0%,100%{rotate:-.35deg}50%{rotate:.35deg}}
@keyframes wave{0%,70%,100%{translate:0 0}80%{translate:0 -.13em}}
@keyframes drift{from{background-position:40% 50%}to{background-position:60% 50%}}
@keyframes turn{0%,100%{rotate:-9deg}50%{rotate:9deg}}
.c{display:inline-block;animation:wave 5s ease-in-out infinite}
.eyebrow{animation:float 4s ease-in-out infinite}
.sheet{animation:sway 11s ease-in-out infinite}
.seal{animation:turn 8s ease-in-out infinite,float 4s ease-in-out infinite}
.names div{animation:float 4.5s ease-in-out infinite}
.names div:nth-child(2){animation-delay:-1.5s}.names div:nth-child(3){animation-delay:-3s}
.w s{display:inline-block;translate:0 14px;transition:opacity .5s,translate .5s}
.w s.on{translate:0 0}
.sign,.num,.end>p,.end footer{animation:float 5s ease-in-out infinite}
.letter,.end{animation:drift 16s ease-in-out infinite alternate}
.end{background:linear-gradient(110deg,#140f0c 30%,#24301f,#140f0c 70%) 0 0/250% 100%}

.statue{position:absolute;inset:0;pointer-events:none;z-index:0}
.statue div{position:sticky;top:8vh;padding:0 2%;animation:statue 9s ease-in-out infinite}
.statue img,.statue canvas{display:block;width:100%;aspect-ratio:555/590;max-height:84vh;object-fit:contain;margin:auto;opacity:.17}
.statue canvas{width:auto;max-width:100%;height:min(84vh,780px)}
@media (max-width:700px){.statue canvas{height:auto;width:100%}.statue div{top:22vh}}
.sheet>:not(.statue){position:relative;z-index:1}
@keyframes statue{50%{translate:0 -16px;scale:1.035}}

#story{height:320vh;position:relative}
#stage{position:sticky;top:0;height:100vh;height:100svh;overflow:hidden;text-align:center}
#wall{position:absolute;inset:-3%;background:url(${WALL_URL}) center/cover;animation:breathe 18s ease-in-out infinite alternate}
#stage::after{content:"";position:absolute;inset:0;box-shadow:inset 0 0 160px 30px #3a2a1a88;pointer-events:none}
#scene{position:absolute;left:50%;top:61%;width:max(104vw,580px);aspect-ratio:1347/736;transform:translate(-49.67%,-55.8%)}
#scene img,#scene canvas{position:absolute;inset:0;width:100%;height:100%;will-change:transform;filter:drop-shadow(0 18px 20px #3a241055)}
.head{text-shadow:0 0 14px #f3ead8,0 0 30px #f3ead8;position:absolute;left:0;right:0;top:8vh;padding:0 16px;z-index:2}
h1{font:500 clamp(38px,6.6vw,92px)/1.05 var(--serif)}
h1 span{display:inline-block;animation:ink 1.3s both}
#after{position:absolute;left:0;right:0;bottom:8vh;padding:0 16px;z-index:2;opacity:0}
#after p{font:600 clamp(24px,4.6vw,60px)/1.2 var(--caps);letter-spacing:.12em;color:var(--green)}
#hint{position:absolute;left:0;right:0;bottom:3vh;font-size:11px;z-index:2;animation:bob 1.8s ease-in-out infinite}
@keyframes breathe{to{transform:scale(1.07)}}
@keyframes ink{from{opacity:0;filter:blur(14px);transform:translateY(40px)}}
@keyframes bob{50%{transform:translateY(-8px)}}

.r{opacity:0;transform:translateY(50px);filter:blur(8px);transition:1.1s cubic-bezier(.2,.8,.2,1)}
.r.in{opacity:1;transform:none;filter:none}

.letter{background:url(${WALL_URL}) center/cover fixed;padding:110px 20px}
.sheet{max-width:780px;margin:auto;background:#f6efdfee;padding:clamp(26px,6vw,72px);border:1px solid #8a6a3a66;outline:1px solid #8a6a3a44;outline-offset:8px;box-shadow:0 40px 90px #3a241055}
.sheet h2{font:500 clamp(30px,4.6vw,46px)/1.15 var(--serif);text-align:center}
.seal{display:block;width:130px;height:130px;border-radius:50%;margin:0 auto 26px;box-shadow:0 10px 30px #3a241055;transition:transform 1.6s cubic-bezier(.2,.9,.2,1),opacity 1s}
.seal.r{transform:scale(2) rotate(-60deg)}.seal.in{transform:none}
.sheet p.w{margin-top:26px}
.w s{text-decoration:none;opacity:.12;transition:opacity .4s}
.w s.on{opacity:1}
.names{display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:14px;margin-top:24px}
.names div{border-top:2px solid var(--gold);background:#fffaf0;padding:20px 10px;text-align:center;font-size:26px;line-height:1.2;box-shadow:0 8px 20px #3a241022}
.names div:hover{translate:0 -8px;box-shadow:0 18px 30px #3a241044}
.names small{display:block;margin-top:8px;font:600 10px/1.6 var(--caps);letter-spacing:.18em;color:var(--green)}
.sign{margin-top:34px;text-align:right;font-style:italic;font-size:36px}
.end{background:var(--night);color:#f1e8d5;text-align:center;padding:110px 20px 50px}
.end h2{font:500 clamp(32px,5vw,58px)/1.15 var(--serif);max-width:700px;margin:18px auto}
.num{font:600 clamp(22px,4vw,34px) var(--caps);margin:28px 0;user-select:all}
.btn{display:inline-block;padding:16px 34px;background:var(--green);color:#fff;text-decoration:none;font:600 13px var(--caps);letter-spacing:.16em;border-radius:50px;animation:float 3s ease-in-out infinite}
.btn:hover,.btn:focus-visible{outline:2px solid var(--gold);outline-offset:4px}
.end footer{margin-top:90px;font:600 11px var(--caps);letter-spacing:.3em;opacity:.6}
`;

export const ItTeamNoticePage: React.FC = () => {
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const still = window.matchMedia('(prefers-reduced-motion:reduce)').matches;
    const clamp = (v: number) => Math.min(1, Math.max(0, v));
    const ease = (v: number) => v * v * (3 - 2 * v);
    const $ = (id: string) => document.getElementById(id);

    // Track DOM mutations for clean unmount / React StrictMode safety
    const cleanups: Array<() => void> = [];
    let cancelled = false;
    const rafIds = new Set<number>();

    // split headings into letters that ripple
    root.querySelectorAll('h1 span,#after p,h2').forEach((el) => {
      const origHtml = el.innerHTML;
      const origAria = el.getAttribute('aria-label');
      let n = 0;
      const walk = (node: Node) =>
        [...node.childNodes].forEach((c) => {
          if (c.nodeType === 3) {
            const f = document.createDocumentFragment();
            (c.textContent || '').split(/( )/).forEach((word) => {
              if (word === ' ' || !word) {
                f.append(word);
                return;
              }
              const w = document.createElement('span');
              w.style.cssText = 'display:inline-block;white-space:nowrap';
              for (const ch of word) {
                const s = document.createElement('span');
                s.className = 'c';
                s.textContent = ch;
                s.style.animationDelay = n++ * 0.07 + 's';
                w.append(s);
              }
              f.append(w);
            });
            (c as ChildNode).replaceWith(f);
          } else if ((c as Element).tagName !== 'BR') {
            walk(c);
          }
        });
      el.setAttribute('aria-label', el.textContent || '');
      walk(el);
      cleanups.push(() => {
        el.innerHTML = origHtml;
        if (origAria === null) el.removeAttribute('aria-label');
        else el.setAttribute('aria-label', origAria);
      });
    });

    // warps the paint itself
    function live(img: HTMLImageElement | null, code: string, cover?: boolean) {
      if (!img) return;
      const go = () => {
        if (cancelled || !img.parentNode) return;
        const cv = document.createElement('canvas');
        const gl = cv.getContext('webgl', { premultipliedAlpha: false });
        if (!gl || still) return;

        const sh = (t: number, s: string) => {
          const o = gl.createShader(t)!;
          gl.shaderSource(o, s);
          gl.compileShader(o);
          if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) {
            console.error(gl.getShaderInfoLog(o));
          }
          return o;
        };

        const pr = gl.createProgram()!;
        gl.attachShader(
          pr,
          sh(
            35633,
            'attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x+1.,1.-p.y)*.5;gl_Position=vec4(p,0,1);}'
          )
        );
        gl.attachShader(
          pr,
          sh(
            35632,
            `precision highp float;varying vec2 v;uniform sampler2D tex;uniform float t,pan;uniform vec2 size,view;
 float blob(vec2 p,vec2 c,vec2 r){vec2 d=(p-c)/r;return exp(-dot(d,d)*2.);}
 vec2 turn(vec2 p,vec2 c,float a,float m){vec2 d=p-c;float s=sin(a*m),k=cos(a*m);return c+mat2(k,s,-s,k)*d;}
 void main(){vec2 uv=v;
 if(pan>=0.){float s=max(view.x/size.x,view.y/size.y)*(1.07+.04*sin(t*.23));vec2 vis=view/(size*s);uv=vec2(pan,.5)*(1.-vis)+v*vis;uv.y=(1.-vis.y)*(.4+.35*sin(t*.31))+v.y*vis.y;}
 vec2 p=uv*size;${code}
 gl_FragColor=texture2D(tex,p/size);}`
          )
        );
        gl.linkProgram(pr);
        gl.useProgram(pr);
        gl.bindBuffer(34962, gl.createBuffer());
        gl.bufferData(34962, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), 35044);
        gl.enableVertexAttribArray(0);
        gl.vertexAttribPointer(0, 2, 5126, false, 0, 0);
        gl.bindTexture(3553, gl.createTexture());
        for (const k of [10242, 10243]) gl.texParameteri(3553, k, 33071);
        gl.texParameteri(3553, 10241, 9729);
        try {
          gl.texImage2D(3553, 0, 6408, 6408, 5121, img);
        } catch {
          return;
        }
        const U = (n: string) => gl.getUniformLocation(pr, n);
        gl.uniform2f(U('size'), img.naturalWidth, img.naturalHeight);
        cv.className = img.className;
        cv.id = img.id;
        cv.setAttribute('role', 'img');
        cv.setAttribute('aria-label', img.alt);
        img.replaceWith(cv);

        let localRaf = 0;
        const draw = (now?: number) => {
          if (cancelled || !cv.parentNode) return;
          const b = (cv.parentNode as Element).getBoundingClientRect();
          if (b.bottom > -50 && b.top < window.innerHeight + 50) {
            const w = cv.offsetWidth;
            const hh = cv.offsetHeight;
            const d = Math.min(window.devicePixelRatio, 1.5);
            if (cv.width !== Math.round(w * d) || cv.height !== Math.round(hh * d)) {
              cv.width = w * d;
              cv.height = hh * d;
              gl.viewport(0, 0, cv.width, cv.height);
            }
            const t = (now || 0) / 1000;
            gl.uniform1f(U('t'), t);
            gl.uniform2f(U('view'), w, hh);
            gl.uniform1f(U('pan'), cover ? (w / hh < 1.3 ? 0.47 + 0.3 * Math.sin(t * 0.28) : 0.5) : -1);
            gl.drawArrays(5, 0, 4);
          }
          localRaf = requestAnimationFrame(draw);
          rafIds.add(localRaf);
        };
        localRaf = requestAnimationFrame(draw);
        rafIds.add(localRaf);

        cleanups.push(() => {
          cancelAnimationFrame(localRaf);
          rafIds.delete(localRaf);
          if (cv.parentNode) {
            cv.replaceWith(img);
          }
          gl.getExtension('WEBGL_lose_context')?.loseContext();
        });
      };

      if (img.complete && img.naturalWidth) {
        go();
      } else {
        const onLoad = () => go();
        img.addEventListener('load', onLoad);
        cleanups.push(() => img.removeEventListener('load', onLoad));
      }
    }

    const words = [...root.querySelectorAll('.w')].map((p) => {
      const origText = p.textContent || '';
      p.innerHTML = origText
        .split(' ')
        .map((w) => `<s>${w}</s>`)
        .join(' ');
      cleanups.push(() => {
        p.textContent = origText;
      });
      return p;
    });

    const io = new IntersectionObserver(
      (es) =>
        es.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add('in');
            io.unobserve(e.target);
          }
        }),
      { threshold: 0.05 }
    );
    root.querySelectorAll('.r').forEach((e) => io.observe(e));
    cleanups.push(() => io.disconnect());

    const start = performance.now();
    let smooth = 0;
    let tickRaf = 0;

    function tick(now: number) {
      if (cancelled) return;
      const storyEl = $('story');
      const sceneEl = $('scene');
      const leftEl = $('L');
      const rightEl = $('R');
      const afterEl = $('after');
      const hintEl = $('hint');

      if (storyEl && sceneEl && leftEl && rightEl && afterEl && hintEl) {
        const st = storyEl.getBoundingClientRect();
        const target = still ? 1 : clamp(-st.top / (st.height - window.innerHeight));
        smooth += (target - smooth) * (still ? 1 : 0.09);
        const reach = ease(clamp(smooth / 0.6));
        const intro = still ? 1 : ease(clamp((now - start) / 2200));
        const sw = sceneEl.offsetWidth;
        const gap = (1 - reach) * sw * 0.17 + (1 - intro) * sw * 0.45;
        const idle = still ? 0 : Math.sin(now / 900) * 5 * (1 - reach);
        const k = sw / 1347;
        leftEl.style.transform = `translate(${-gap + 10 * k * reach}px,${(1 - reach) * 40 - 14 * k * reach + idle}px)`;
        rightEl.style.transform = `translate(${gap - 9 * k * reach}px,${-(1 - reach) * 30 + 14 * k * reach - idle}px)`;
        const hit = clamp((smooth - 0.57) / 0.18);
        afterEl.style.opacity = String(hit);
        afterEl.style.transform = `translateY(${(1 - hit) * 40}px)`;
        hintEl.style.opacity = String(1 - clamp(smooth * 8));
        for (const p of words) {
          const b = p.getBoundingClientRect();
          if (b.top < window.innerHeight * 0.88) {
            const n = still
              ? 999
              : Math.ceil(clamp((window.innerHeight * 0.88 - b.top) / (window.innerHeight * 0.28)) * p.children.length);
            for (let i = 0; i < n && i < p.children.length; i++) {
              p.children[i].classList.add('on');
            }
          }
        }
      }
      tickRaf = requestAnimationFrame(tick);
      rafIds.add(tickRaf);
    }
    tickRaf = requestAnimationFrame(tick);
    rafIds.add(tickRaf);

    // hands: fingers curl and reach, wrists roll
    live(
      $('L') as HTMLImageElement | null,
      `float f=blob(p,vec2(560.,370.),vec2(170.,150.));p=turn(p,vec2(350.,270.),.05*sin(t*1.7),f);
 p=turn(p,vec2(430.,330.),.09*sin(t*2.3+1.),blob(p,vec2(480.,460.),vec2(90.,80.)));p.y+=7.*sin(t*1.2+p.x*.006)*smoothstep(50.,500.,p.x);`
    );
    live(
      $('R') as HTMLImageElement | null,
      `p=turn(p,vec2(900.,390.),.055*sin(t*1.5+2.),blob(p,vec2(760.,400.),vec2(130.,80.)));
 p=turn(p,vec2(960.,450.),.08*sin(t*2.1),blob(p,vec2(900.,550.),vec2(140.,110.)));p.y+=7.*sin(t*1.1+2.-p.x*.006)*smoothstep(1300.,850.,p.x);`
    );
    // statue: torch flame flickers, head and crown move, ink ripples
    live(
      $('statue') as HTMLImageElement | null,
      `vec2 o=p;
 float flame=blob(o,vec2(80.,55.),vec2(110.,90.));p+=flame*vec2(9.*sin(t*7.+o.y*.09),6.*sin(t*9.+o.x*.08));
 p=turn(p,vec2(180.,420.),.035*sin(t*1.1),blob(o,vec2(90.,120.),vec2(170.,190.)));
 p=turn(p,vec2(325.,470.),.05*sin(t*.8+1.),blob(o,vec2(335.,270.),vec2(170.,180.)));
 p+=2.5*vec2(sin(t*1.6+o.y*.035),cos(t*1.3+o.x*.03));`
    );

    return () => {
      cancelled = true;
      rafIds.forEach((id) => cancelAnimationFrame(id));
      rafIds.clear();
      for (let i = cleanups.length - 1; i >= 0; i--) {
        cleanups[i]();
      }
    };
  }, []);

  return (
    <div ref={rootRef}>
      <style>{PAGE_CSS}</style>

      <section id="story">
        <div id="stage">
          <div id="wall" />
          <div id="scene">
            <img id="L" src={LEFT_HAND_URL} alt="A hand reaching to the right, after Michelangelo" />
            <img id="R" src={RIGHT_HAND_URL} alt="A hand reaching to the left" />
          </div>
          <div className="head" id="head">
            <p className="eyebrow" style={{ marginBottom: '14px' }}>
              A MESSAGE FROM THE IT TEAM
            </p>
            <h1>
              <span style={{ animationDelay: '.3s' }}>One chapter online</span>
              <br />
              <span style={{ animationDelay: '.8s' }}>comes to an end.</span>
            </h1>
          </div>
          <div id="after">
            <p>VERITAS MUN CONTINUES</p>
          </div>
          <p className="eyebrow" id="hint">
            SCROLL ↓
          </p>
        </div>
      </section>

      <section className="letter">
        <article className="sheet r">
          <div className="statue" aria-hidden="true">
            <div>
              <img id="statue" src={STATUE_URL} alt="" />
            </div>
          </div>
          <img className="seal r" src={LOGO_URL} alt="VERITAS MUN emblem" />
          <h2 className="r">A Note from the VERITAS MUN IT Team</h2>
          <p className="w">
            As our time working on the VERITAS MUN website comes to an end, we want to express our appreciation to
            everyone who made this journey worthwhile.
          </p>
          <p className="w">A special thank you to:</p>
          <div className="names">
            <div className="r">
              Laila Mohammad<small>SECRETARY-GENERAL</small>
            </div>
            <div className="r">
              Laya Shahwan<small>DEPUTY SECRETARY-GENERAL</small>
            </div>
            <div className="r">
              Zain Rawasheda<small>UNDER-SECRETARY-GENERAL</small>
            </div>
          </div>
          <p className="w">
            For their leadership, dedication, and the tremendous effort they have invested in VERITAS MUN. Their
            commitment and hard work have played an important role in shaping this conference. We also extend our
            sincere appreciation to every member of the Executive Board for their contributions and commitment.
          </p>
          <p className="w">
            Although the website will be going offline, VERITAS MUN will continue. The IT Team will simply be stepping
            away from its responsibilities. We are proud of what we have built and grateful to have been part of it.
          </p>
          <p className="w">Wishing the entire VERITAS MUN team continued success.</p>
          <p className="sign r">— The IT Team</p>
        </article>
      </section>

      <section className="end">
        <p className="eyebrow r">FUTURE COLLABORATIONS</p>
        <h2 className="r">Work with us on your next conference or project.</h2>
        <p className="r">
          For anyone interested in working on MUN conferences or future projects, feel free to contact us.
        </p>
        <p className="num r">+966 55 879 2598</p>
        <a className="btn" target="_blank" rel="noopener" href={WHATSAPP_URL}>
          MESSAGE ON WHATSAPP
        </a>
        <footer>VERITAS MUN · A FAREWELL NOTE FROM THE IT TEAM</footer>
      </section>
    </div>
  );
};

export default ItTeamNoticePage;
