const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./desktop-HgtfZkOt.js","./MicLabel-C-jDcSrk.js"])))=>i.map(i=>d[i]);
import{l as L,m as v,_ as V,cl as E}from"./MicLabel-C-jDcSrk.js";import{T as W,m as _,c as $}from"./TunerMachine-Bn0rzScP.js";import{b as K,a as Y,p as U,c as D}from"./desktop-HgtfZkOt.js";const X='<svg width="14" height="14" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M13.0908 14.3334C12.972 14.3334 12.9125 14.1898 12.9965 14.1058L17.7021 9.40022C17.9625 9.13987 17.9625 8.71776 17.7021 8.45741L16.2879 7.04319C16.0275 6.78284 15.6054 6.78284 15.3451 7.04319L6.8598 15.5285C6.59945 15.7888 6.59945 16.2109 6.8598 16.4713L8.27401 17.8855L8.27536 17.8868L15.3453 24.9568C15.6057 25.2172 16.0278 25.2172 16.2881 24.9568L17.7024 23.5426C17.9627 23.2822 17.9627 22.8601 17.7024 22.5998L12.9969 17.8944C12.9129 17.8104 12.9724 17.6668 13.0912 17.6668L26 17.6668C26.3682 17.6668 26.6667 17.3683 26.6667 17.0001V15.0001C26.6667 14.6319 26.3682 14.3334 26 14.3334L13.0908 14.3334Z" fill="currentColor"/></svg>',Z='<svg width="16" height="16" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M15.6038 12.2147C16.0439 12.5399 16.6667 12.2257 16.6667 11.6786V10.1789C16.6667 10.1001 16.7351 10.0384 16.8134 10.0479C20.1116 10.4494 22.6667 13.2593 22.6667 16.6659C22.6667 20.3481 19.6817 23.3332 15.9995 23.3332C12.542 23.3332 9.69927 20.7014 9.36509 17.332C9.32875 16.9655 9.03371 16.6662 8.66548 16.6662L6.66655 16.6666C6.29841 16.6666 5.99769 16.966 6.02187 17.3334C6.36494 22.5454 10.7012 26.6667 16 26.6667C21.5228 26.6667 26 22.1895 26 16.6667C26 11.4103 21.9444 7.10112 16.7916 6.69757C16.7216 6.69209 16.6667 6.63396 16.6667 6.56372V4.98824C16.6667 4.44106 16.0439 4.12689 15.6038 4.45206L11.0765 7.79738C10.7159 8.06387 10.7159 8.60326 11.0766 8.86973L15.6038 12.2147Z" fill="currentColor"/></svg>',M="M24.9266 7.57992C25.015 7.60672 25.0886 7.64746 25.2462 7.80506L26.956 9.51488C27.1136 9.67248 27.1543 9.74604 27.1811 9.83447C27.2079 9.9229 27.2079 10.0133 27.1811 10.1018C27.1543 10.1902 27.1136 10.2638 26.956 10.4214L13.1822 24.1951C13.0246 24.3527 12.951 24.3935 12.8626 24.4203C12.797 24.4402 12.7304 24.4453 12.6642 24.4357L12.7319 24.4203C12.6435 24.4471 12.553 24.4471 12.4646 24.4203C12.3762 24.3935 12.3026 24.3527 12.145 24.1951L5.04407 17.0942C4.88647 16.9366 4.84573 16.863 4.81893 16.7746C4.79213 16.6862 4.79213 16.5957 4.81893 16.5073C4.84573 16.4189 4.88647 16.3453 5.04407 16.1877L6.7539 14.4779C6.9115 14.3203 6.98506 14.2796 7.07349 14.2528C7.16191 14.226 7.25235 14.226 7.34078 14.2528C7.42921 14.2796 7.50277 14.3203 7.66037 14.4779L12.6628 19.4808L24.3397 7.80506C24.4973 7.64746 24.5709 7.60672 24.6593 7.57992C24.7477 7.55311 24.8382 7.55311 24.9266 7.57992Z",H=`<svg width="16" height="16" viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="${M}" fill="currentColor"/></svg>`,I=`<svg class="tuner-check" viewBox="0 0 32 32" aria-hidden="true"><path d="${M}" /></svg>`,j=new Path2D(M),f=8,T=24,z=70,N=24,k=.45,A=4,J=2,Q=960,tt=760,et=560,st=380,it=416;class ot{app;texture;source;entry;part;selectedDifficulty;machine;container=null;canvas=null;ctx2d=null;meterFill=null;dpr=1;rafId=0;layout="large";short=!1;layoutObserver=null;boxEls=null;invertStrings=!1;inputGain=1;constructor(t,e,s,i,a,n=null){this.app=t,this.texture=e,this.source=s,this.entry=i,this.part=a,this.selectedDifficulty=n,this.machine=new W(a.tuningOffsets??[],L().inputGain??1,r=>v.setGain(r))}async mount(t){this.container=t;const e=L(),s=e.tunerAutoAdvance??!0;this.invertStrings=e.invertStrings,this.inputGain=e.inputGain??1,this.machine.setInputGain(this.inputGain),t.innerHTML=`
            <div class="tuner-screen">
                <div class="tuner-nav-bar">
                    <button class="btn btn-dark" id="tuner-nav-back" type="button">
                        ${X}
                        <span>Setup</span>
                    </button>
                </div>
                <div class="tuner-body">
                    <div class="tuner-main" data-layout="large">

                        <div class="tuner-controls-row">
                            <label class="tuner-ctrl-inline">
                                <span class="tuner-ctrl-label-inline">Mic</span>
                                <select class="tuner-select" id="tuner-input-select">
                                    <option value="">Default mic</option>
                                </select>
                                <div class="tuner-meter"><div class="tuner-meter-fill" id="tuner-meter-fill"></div></div>
                            </label>
                            <label class="tuner-ctrl-inline">
                                <span class="tuner-ctrl-label-inline">Gain</span>
                                <input type="range" class="tuner-gain-slider" id="tuner-gain"
                                    min="1" max="24" step="0.5" value="${this.inputGain}" />
                                <span id="tuner-gain-val">${this.inputGain}×</span>
                            </label>
                        </div>

                        <div class="tuner-canvas-wrap">
                            <canvas id="tuner-canvas" width="960" height="540"></canvas>
                            ${this.boxesHtml()}
                            <div class="tuner-complete-overlay hidden" id="tuner-complete">
                                ${I}
                                <div class="tuner-in-tune">In tune!</div>
                                ${s?"":`<button class="btn btn-light btn-lg tuner-exit-btn" id="tuner-exit-complete">${H}<span>Done</span></button>`}
                            </div>
                            <div class="tuner-mic-wait hidden" id="tuner-mic-wait">Waiting for mic access…</div>
                        </div>

                        <div class="tuner-actions-row">
                            <button class="btn btn-dark btn-lg tuner-action-btn" id="tuner-restart">
                                ${Z}
                                <span>Retune</span>
                            </button>
                            <button class="btn btn-light btn-lg tuner-action-btn" id="tuner-back">
                                ${H}
                                <span>Done</span>
                            </button>
                        </div>

                    </div>
                </div>
            </div>`,this.canvas=t.querySelector("#tuner-canvas"),this.meterFill=t.querySelector("#tuner-meter-fill"),this.ctx2d=this.canvas.getContext("2d"),this.bindBoxes(t),this.dpr=window.devicePixelRatio||1;const i=this.canvas.width,a=this.canvas.height;this.canvas.style.width=`${i}px`,this.canvas.style.height=`${a}px`,this.canvas.width=Math.round(i*this.dpr),this.canvas.height=Math.round(a*this.dpr),this.ctx2d.scale(this.dpr,this.dpr),t.querySelector("#tuner-restart")?.addEventListener("click",()=>this.restart()),t.querySelector("#tuner-back").addEventListener("click",()=>this.exit()),t.querySelector("#tuner-nav-back").addEventListener("click",()=>this.back()),this.app.activeInstrumentType=this.part.type,this.app.onSettingsChange=o=>{this.invertStrings=o.invertStrings},t.querySelector("#tuner-exit-complete")?.addEventListener("click",()=>this.exit());const n=t.querySelector("#tuner-input-select");n&&K(n);const r=t.querySelector("#tuner-gain");r&&Y(r,t.querySelector("#tuner-gain-val"),o=>{this.inputGain=o,this.machine.setInputGain(o)});const c=t.querySelector(".tuner-body");this.layoutObserver=new ResizeObserver(()=>this.applyLayout(c)),this.layoutObserver.observe(c),this.applyLayout(c),this.rafId=requestAnimationFrame(o=>this.tick(o)),v.setGain(this.inputGain),this.startDetector(t)}unmount(){cancelAnimationFrame(this.rafId),this.layoutObserver?.disconnect(),this.layoutObserver=null,this.app.activeInstrumentType=null,this.app.onSettingsChange=null,this.container&&(this.container.innerHTML=""),this.container=null,this.canvas=null,this.meterFill=null,this.boxEls=null,this.ctx2d=null}async startDetector(t){const e=t.querySelector("#tuner-mic-wait");e&&e.classList.remove("hidden");const s=await v.acquire();if(!this.container)return;if(!s){e&&(e.textContent="Mic access denied. Go back to Setup.");return}e&&e.classList.add("hidden");const i=t.querySelector("#tuner-input-select");i&&await U(i)}tick(t){if(!this.canvas||!this.ctx2d)return;const e=v.current?.detect()??null;this.machine.update(t,e,v.current?.lastRms??0),this.machine.phase.tag==="complete"&&this.container?.querySelector("#tuner-complete")?.classList.remove("hidden"),this.layout==="large"?this.drawCanvas():this.updateBoxes(),this.rafId=requestAnimationFrame(i=>this.tick(i)),(L().tunerAutoAdvance??!0)&&this.machine.takeCompleteHold(t)&&this.exit()}restart(){this.machine.restart(),this.container?.querySelector("#tuner-complete")?.classList.add("hidden")}back(){cancelAnimationFrame(this.rafId),V(async()=>{const{SetupScreen:t}=await import("./desktop-HgtfZkOt.js").then(e=>e.S);return{SetupScreen:t}},__vite__mapDeps([0,1]),import.meta.url).then(({SetupScreen:t})=>{this.app.navigate(new t(this.app,this.texture,this.source,this.entry,this.part,this.selectedDifficulty))})}exit(){this.back()}drawCanvas(){const t=this.canvas,e=this.ctx2d,s=this.machine,i=s.offsets.length,a=t.width/this.dpr,n=t.height/this.dpr;if(e.clearRect(0,0,a,n),i===0)return;const r=24,c=i>1?(r+A/2+k*n/(i-1))/(1+2*k/(i-1)):n/2,o=c,R=c,b=r+N+44,P=r+z,B=n-o-R,y=i>1?B/(i-1):0,x=u=>this.invertStrings?o+u*y:o+(i-1-u)*y,C=s.currentString,O=s.phase.tag==="validation",g=s.dwellProgress,S=a-P-b,G=b+S+12,w=s.showNeedle;let m=0;if(w){const u=Math.max(-50,Math.min(50,s.displayCents)),h=i>1?y:50,d=-(u/50)*h*k;m=x(C)+d,m=x(C)+d*(1-g);const p=A+g*(f-A);e.fillStyle="#ffffff",e.beginPath(),e.roundRect(G,m-p/2,T,p,p/2),e.fill()}for(let u=0;u<i;u++){const h=x(u),d=u===C,p=E(u)??"#ffffff";e.globalAlpha=d?1:O?.55:.35,e.fillStyle=p,e.beginPath(),e.roundRect(b,h-f/2,S,f,f/2),e.fill(),e.globalAlpha=1,d&&w&&g>0&&nt(e,b,h,S,g);const F=s.targetMidis[u];e.fillStyle=d?"#fff":"#8b8b8b",e.font=`${d?"600 ":""}16px 'Inter', system-ui, sans-serif`,e.textAlign="left",e.textBaseline="middle",e.fillText(_(F),r+N,h);const q=s.checkState(u);q&&at(e,r+6,h,q==="done"?"#ffffff":"#515151")}w&&(e.fillStyle="#c8c8c8",e.font="14px 'Inter', system-ui, sans-serif",e.textAlign="left",e.textBaseline="middle",e.fillText($(s.displayCents),G+T+8,m)),this.meterFill&&D(this.meterFill)}boxesHtml(){const t=this.machine.offsets.length;return`
            <div class="tuner-boxes">
                <div class="tuner-box tuner-box1" id="tuner-box1">
                    <div class="tuner-box1-border"></div>
                    <div class="tuner-box1-wipe" id="tuner-box1-wipe"></div>
                    <div class="tuner-box1-label" id="tuner-box1-label"></div>
                    <div class="tuner-box1-lane">
                        <div class="tuner-box1-track"><div class="tuner-box1-tick"></div></div>
                        <div class="tuner-box1-bar hidden" id="tuner-box1-bar"></div>
                        <div class="tuner-box1-cents hidden" id="tuner-box1-cents"></div>
                    </div>
                </div>
                <div class="tuner-box tuner-box2" id="tuner-box2">
                    ${Array.from({length:t},(s,i)=>i).map(s=>`
                        <div class="tuner-box2-col" data-string="${s}" style="color:${E(s)??"#fff"}">
                            ${I}
                            <span class="tuner-box2-name">${_(this.machine.targetMidis[s])}</span>
                            <div class="tuner-box2-line"></div>
                        </div>`).join("")}
                </div>
            </div>`}bindBoxes(t){this.boxEls={box1:t.querySelector("#tuner-box1"),wipe:t.querySelector("#tuner-box1-wipe"),label:t.querySelector("#tuner-box1-label"),bar:t.querySelector("#tuner-box1-bar"),cents:t.querySelector("#tuner-box1-cents"),cols:[...t.querySelectorAll(".tuner-box2-col")]}}applyLayout(t){const e=t.clientWidth-32,s=t.clientHeight-32,i=s<st,a=e>=Q&&s>=tt?"large":e>=et||i&&e>=it?"medium":"narrow";if(a===this.layout&&i===this.short)return;this.layout=a,this.short=i;const n=t.querySelector(".tuner-main");n?.setAttribute("data-layout",a),n?.toggleAttribute("data-short",i)}updateBoxes(){const t=this.boxEls;if(!t)return;const e=this.machine,s=e.currentString,i=s>=0?E(s)??"#fff":"#555";t.box1.style.setProperty("--string-color",i),t.label.textContent=s>=0?_(e.targetMidis[s]):"";const a=e.showNeedle;if(t.bar.classList.toggle("hidden",!a),t.cents.classList.toggle("hidden",!a),a){const n=Math.max(-50,Math.min(50,e.displayCents))+50;t.bar.style.left=`${n}%`,t.cents.style.left=`${n}%`,t.cents.style.transform=`translateX(-${n}%)`,t.cents.textContent=$(e.displayCents);const r=e.dwellProgress,c=n*(1-r),o=100-(n+(100-n)*r);t.wipe.style.clipPath=r>0?`inset(0 ${o}% 0 ${c}%)`:"inset(0 100% 0 100%)"}else t.wipe.style.clipPath="inset(0 100% 0 100%)";for(const n of t.cols){const r=Number(n.dataset.string),c=e.checkState(r);n.classList.toggle("current",r===s),n.dataset.check=c??""}this.meterFill&&D(this.meterFill)}}function nt(l,t,e,s,i){const a=J,n=t-a/2,r=s+a,c=f+a;l.save(),l.beginPath(),l.rect(n+r*(1-i),e-c,r*i,c*2),l.clip(),l.strokeStyle="#ffffff",l.lineWidth=a,l.beginPath(),l.roundRect(n,e-c/2,r,c,c/2),l.stroke(),l.restore()}function at(l,t,e,s){l.save(),l.translate(t-8,e-9),l.scale(.5,.5),l.fillStyle=s,l.fill(j),l.restore()}export{ot as TunerScreen};
