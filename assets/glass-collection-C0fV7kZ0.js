import{C as e,E as t,Ft as n,G as r,Ht as i,It as a,Jt as o,K as s,Lt as c,N as l,Ot as u,P as d,Qt as f,R as p,S as m,T as h,U as g,Ut as _,Vt as v,W as y,Wt as b,_ as x,b as S,ct as C,en as w,f as T,g as E,ht as D,jt as O,kt as ee,nn as k,qt as A,st as te,v as j,w as M,wt as N,x as P,y as F}from"./index-CoZW-b7n.js";import{a as I,c as L,d as R,f as z,h as ne,i as B,l as re,m as ie,n as V,o as H,p as U,r as W,s as G,t as K,u as q}from"./controls-Dxzfe_M6.js";import{t as J}from"./glass-collection-BSMC63Kv.js";var ae={name:`cloud-sync`,size:24,node:[[`path`,{d:`m17 18-1.535 1.605a5 5 0 0 1-8-1.5`,key:`adpv5j`}],[`path`,{d:`M17 22v-4h-4`,key:`ex1ofj`}],[`path`,{d:`M20.996 15.251A4.5 4.5 0 0 0 17.495 8h-1.79a7 7 0 1 0-12.709 5.607`,key:`ziqt14`}],[`path`,{d:`M7 10v4h4`,key:`1j6gx1`}],[`path`,{d:`m7 14 1.535-1.605a5 5 0 0 1 8 1.5`,key:`19q5h7`}]]};ae.node;var oe=A(ae),se={name:`cloud`,size:24,node:[[`path`,{d:`M17.5 19H9a7 7 0 1 1 6.71-9h1.79a4.5 4.5 0 1 1 0 9Z`,key:`p7xjir`}]]};se.node;var ce=A(se),le={name:`lock`,size:24,node:[[`rect`,{width:`18`,height:`11`,x:`3`,y:`11`,rx:`2`,ry:`2`,key:`1w4ew1`}],[`path`,{d:`M7 11V7a5 5 0 0 1 10 0v4`,key:`fwvmzm`}]]};le.node;var ue=A(le),de={name:`save`,size:24,node:[[`path`,{d:`M15.2 3a2 2 0 0 1 1.4.6l3.8 3.8a2 2 0 0 1 .6 1.4V19a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z`,key:`1c8476`}],[`path`,{d:`M17 21v-7a1 1 0 0 0-1-1H8a1 1 0 0 0-1 1v7`,key:`1ydtos`}],[`path`,{d:`M7 3v4a1 1 0 0 0 1 1h7`,key:`t51u73`}]]};de.node;var fe=A(de),pe={name:`wifi`,size:24,node:[[`path`,{d:`M12 20h.01`,key:`zekei9`}],[`path`,{d:`M2 8.82a15 15 0 0 1 20 0`,key:`dnpr2z`}],[`path`,{d:`M5 12.859a10 10 0 0 1 14 0`,key:`1x1e6c`}],[`path`,{d:`M8.5 16.429a5 5 0 0 1 7 0`,key:`1bycff`}]]};pe.node;var me=A(pe),Y=o();function he({trigger:e,label:t,children:n,placement:r=`bottom start`,open:i,defaultOpen:a,onOpenChange:o,className:s}){return(0,Y.jsxs)(te,{isOpen:i,defaultOpen:a,onOpenChange:o,children:[e,(0,Y.jsx)(d,{placement:r,render:e=>(0,Y.jsx)(`div`,{...e,"aria-labelledby":void 0}),children:(0,Y.jsx)(C,{"aria-label":t,className:[`eu-glass-popover`,s].filter(Boolean).join(` `),children:n})})]})}function ge({label:e,items:t,value:n,defaultValue:i,onValueChange:a,keyboardActivation:o,keepMounted:c,className:l}){return(0,Y.jsxs)(r,{className:[`eu-glass-tabs`,l].filter(Boolean).join(` `),selectedKey:n,defaultSelectedKey:i??t.find(e=>!e.disabled)?.value,keyboardActivation:o,onSelectionChange:e=>a?.(e),children:[(0,Y.jsx)(s,{"aria-label":e,className:`dk-tab-list`,render:e=>(0,Y.jsxs)(`div`,{...e,children:[(0,Y.jsx)(ie,{}),e.children]}),children:t.map(e=>(0,Y.jsx)(y,{id:e.value,isDisabled:e.disabled,className:`eu-glass-tab`,children:(0,Y.jsx)(`span`,{className:`eu-glass-segment-label`,"data-eu-label":e.label,children:(0,Y.jsx)(`span`,{children:e.label})})},e.value))}),t.map(e=>(0,Y.jsx)(g,{id:e.value,className:`eu-glass-tab-panel`,shouldForceMount:c,children:e.content},e.value))]})}var X=k(w(),1),_e=(...e)=>e.filter(Boolean).join(` `),Z=(e,t,n)=>Math.min(n,Math.max(t,e)),ve=e=>e*e*(3-2*e);function ye({label:e,min:t=0,max:n=100,step:r=1,value:i,name:a,unit:o,hideLabel:s,disabled:c,className:l,onValueChange:d}){let f=(0,X.useId)(),p=ne(),m=(0,X.useRef)(p);m.current=p;let h=(0,X.useRef)(null),g=(0,X.useRef)({value:i,onValueChange:d}),_=(0,X.useRef)(void 0);(0,X.useLayoutEffect)(()=>{g.current={value:i,onValueChange:d}},[i,d]),(0,X.useLayoutEffect)(()=>{_.current?.()},[i,t,n,r,c,p]),(0,X.useLayoutEffect)(()=>{let e=h.current,t=e.parentElement,n=t.firstElementChild,r=n.querySelector(`.dk-slider-fill`),i=n.lastElementChild,a=t.querySelector(`.eu-slider-hit`),o=e.ownerDocument.defaultView,s=o.matchMedia?.(`(prefers-reduced-motion:reduce)`),c=new o.AbortController,l={signal:c.signal},d=g.current.value,f=0,p=!1,v=NaN,y=NaN,b=0,x=d,S=0,C=0,w=0,T=0,E=0,D=0,O={strain:0,velocity:0},k={strain:0,velocity:0},A=null,te,j,M=()=>!s?.matches&&!m.current,N=()=>o.getComputedStyle(e).direction===`rtl`;function P(t){d=t;let n=Z((t-Number(e.min))/(Number(e.max)-Number(e.min)||1),0,1),a=(p?1:-1)*(1-n)*100,o=(p?1-n:n)*f;a!==v&&(v=a,r.style.setProperty(`--dk-slider-shift`,a+`%`)),o!==y&&(y=o,i.style.translate=o+`px 0`)}function F(){o.cancelAnimationFrame(b),b=0}function I(e,t=190,n=!1){let r=n||!M();if(!r&&b&&x===e)return;if(F(),p=N(),x=e,r||e===d){P(e);return}let i=d,a=0,s=o.performance.now(),c=n=>{a+=Z(n-s,0,32),s=n;let r=Math.min(1,a/t);P(i+(e-i)*ve(r)),b=r<1?o.requestAnimationFrame(c):0};b=o.requestAnimationFrame(c)}function L(e=n.clientWidth,t=N()){let i=t!==p;A&&(e!==f||i)&&U(void 0,!0),f=e,p=t,i?(F(),r.removeAttribute(`data-follow`),P(g.current.value)):P(d)}function R(){o.cancelAnimationFrame(C),C=T=E=D=0,O.strain=O.velocity=k.strain=k.velocity=0,i.style.removeProperty(`--eu-slider-strain-x`),i.style.removeProperty(`--eu-slider-strain-y`)}function z(e){let t=e<D,n=Z((A?.edge??0)+(t?T:0),-1,1),r=Z((A?.lift??0)+(t?E:0),-1,1),a=Z(e-w,0,32),s=Math.max(1,Math.ceil(a/8)),c=a/s/1e3;for(let e=0;e<s;e++)re(O,n,c),re(k,r,c);w=e,i.style.setProperty(`--eu-slider-strain-x`,Z(O.strain,-1,1).toFixed(3)),i.style.setProperty(`--eu-slider-strain-y`,Z(k.strain,-1,1).toFixed(3));let l=!t&&Math.abs(O.strain-n)+Math.abs(k.strain-r)<.01&&Math.abs(O.velocity)+Math.abs(k.velocity)<.065;l&&!n&&!r?R():C=l?0:o.requestAnimationFrame(z)}function ne(e,t){if(!M())return;let n=e.x-e.sampleX,r=e.y-e.sampleY,i=Z(e.time-e.sampleTime,8,56);if(e.sampleX=e.x,e.sampleY=e.y,e.sampleTime=e.time,e.edge=Math.tanh((t-Z(t,0,e.width))/31),e.lift=Math.tanh((e.y-e.startY)/39),!n&&!r)return;let a=o.performance.now();T=.79*Math.tanh(n/i*1.4),E=.32*Math.tanh(r/i*1.2),D=a+58,C||=(w=a,o.requestAnimationFrame(z))}function B(e,t){let n=Z(t/e.width,0,1);return e.min+(p?1-n:n)*(e.max-e.min)}function ie(e,t){let n=Math.min(Math.floor((e.max-e.min)/e.step+1e-10),Math.round((t-e.min)/e.step)),r=Number((e.min+n*e.step).toPrecision(14)),i=e.sent;e.sent=te=r,r!==g.current.value&&r!==i&&g.current.onValueChange(r)}function V(e,t,n){let r=Math.abs(t-e.startX),i=Math.abs(n-e.startY);return r>2&&r>i*1.25}function H(t=o.performance.now()){if(S=0,!A)return;if(e.matches(`:disabled`)){U(void 0,!0);return}let n=A,i=n.x-n.left-n.grab;if(n.touch&&!n.horizontalTouch){if(!V(n,n.x,n.y))return;n.horizontalTouch=!0}let a=B(n,i);if(n.kind!==`drag`){let e=Math.abs(n.x-n.startX),i=Math.abs(n.y-n.startY);if(n.kind===`track`?e<4:e+i<1)return;n.kind===`track`&&b&&(F(),n.handoff={offset:d-a,lastFrame:t,elapsed:0}),n.kind=`drag`,r.setAttribute(`data-follow`,``)}ie(n,a);let s=1;n.handoff&&M()&&(n.handoff.elapsed+=Z(t-n.handoff.lastFrame,0,32),n.handoff.lastFrame=t,s=Math.min(1,n.handoff.elapsed/135)),P(a+(n.handoff?.offset??0)*(1-ve(s))),ne(n,i),s<1?S=o.requestAnimationFrame(H):n.handoff=void 0}function U(n,i=!1){if(!A||n&&n.pointerId!==A.id)return;let a=A;i||=e.matches(`:disabled`),o.cancelAnimationFrame(S),S=0,!i&&n&&(a.x=n.clientX,a.y=n.clientY,a.time=n.timeStamp,a.kind===`track`&&Math.abs(a.y-a.startY)<9?ie(a,B(a,a.x-a.left)):(a.kind===`drag`||a.kind===`thumb`&&a.x!==a.startX)&&H()),o.cancelAnimationFrame(S),S=0,A=null,q(),D=0,i?R():!C&&(O.strain||k.strain)&&(w=o.performance.now(),C=o.requestAnimationFrame(z)),t.classList.remove(`is-scrubbing`),(i||a.kind===`track`)&&r.removeAttribute(`data-follow`),e.hasPointerCapture(a.id)&&e.releasePointerCapture(a.id),I(g.current.value,a.kind===`drag`||i?120:190,i&&a.kind!==`track`)}a.addEventListener(`pointerdown`,i=>{if(!i.isPrimary||i.button!==0||e.matches(`:disabled`))return;U(void 0,!0),F();let a=n.getBoundingClientRect(),o=Number(e.min),s=Number(e.max);if(!a.width||o>=s)return;p=N();let c=(d-o)/(s-o),l=a.left+(p?1-c:c)*a.width,{clientX:u,clientY:f,timeStamp:m}=i,h=Math.abs(u-l)<21;A={id:i.pointerId,left:a.left,width:a.width,min:o,max:s,step:Number(e.step)||1,grab:h?u-l:0,touch:i.pointerType===`touch`,kind:h?`thumb`:`track`,startX:u,startY:f,x:u,y:f,time:m,sampleX:u,sampleY:f,sampleTime:m,edge:0,lift:0},e.setAttribute(`data-eu-slider-pointer-focus`,``),i.preventDefault(),e.focus({preventScroll:!0}),e.setPointerCapture(i.pointerId),K(),t.classList.add(`is-scrubbing`),h||(r.removeAttribute(`data-follow`),I(B(A,u-a.left)))},l),a.addEventListener(`touchmove`,e=>{let t=A,n=e.touches[0];t?.touch&&e.touches.length===1&&(t.horizontalTouch||V(t,n.clientX,n.clientY))&&(t.horizontalTouch=!0,e.cancelable&&e.preventDefault())},{...l,passive:!1});function W(t){A&&t.pointerId===A.id&&(!e.hasPointerCapture(A.id)||ee(t,o)?U(t,!0):(A.x=t.clientX,A.y=t.clientY,A.time=t.timeStamp,S||=o.requestAnimationFrame(H)))}function G(e){u(e,o)&&U(e,!0)}function K(){o.addEventListener(`pointermove`,W,{passive:!0,capture:!0}),o.addEventListener(`pointerout`,G,{passive:!0,capture:!0})}function q(){o.removeEventListener(`pointermove`,W,!0),o.removeEventListener(`pointerout`,G,!0)}e.addEventListener(`pointerup`,e=>{A?.id===e.pointerId&&N()!==p?L():U(e)},l),e.addEventListener(`pointercancel`,e=>U(e,!0),l),e.addEventListener(`lostpointercapture`,e=>U(e,!0),l),e.addEventListener(`input`,()=>{j=e.valueAsNumber},l),e.addEventListener(`blur`,()=>e.removeAttribute(`data-eu-slider-pointer-focus`),l),e.addEventListener(`keydown`,t=>{e.removeAttribute(`data-eu-slider-pointer-focus`),t.key===`Escape`&&A&&U(void 0,!0)},l),o.addEventListener(`blur`,()=>U(void 0,!0),l),e.ownerDocument.addEventListener(`visibilitychange`,()=>{e.ownerDocument.hidden&&U(void 0,!0)},l),s?.addEventListener(`change`,()=>_.current?.(),l);let J=o.ResizeObserver&&new o.ResizeObserver(e=>{let t=f,r=p;for(let{target:i,contentRect:a}of e)i===n?t=a.width:a.height&&(r=!a.width);L(t,r)});return J?(J.observe(n),J.observe(a.firstElementChild)):L(),o.addEventListener(`resize`,()=>{U(void 0,!0),J||L()},l),_.current=()=>{if(A&&(e.matches(`:disabled`)||A.min!==Number(e.min)||A.max!==Number(e.max)||A.step!==(Number(e.step)||1))&&U(void 0,!0),M()||(R(),A&&(b||A.handoff)&&(F(),A.handoff=void 0,P(B(A,A.x-A.left-A.grab)))),!A){let e=g.current.value,t=e===j;(t||e!==te)&&r.removeAttribute(`data-follow`),I(e,180,t)}j=void 0},()=>{q(),c.abort(),J?.disconnect(),R(),o.cancelAnimationFrame(b),o.cancelAnimationFrame(S),_.current=void 0}},[]);let v=e=>o?e+` `+o:String(e);return(0,Y.jsxs)(`div`,{className:_e(`dk-range`,l),"data-disabled":c||void 0,children:[!s&&(0,Y.jsx)(`label`,{htmlFor:f,children:e}),(0,Y.jsxs)(`div`,{className:`dk-slider-control`,children:[(0,Y.jsxs)(`span`,{className:`dk-slider-rail`,"aria-hidden":`true`,children:[(0,Y.jsx)(`span`,{className:`dk-slider-fill-clip`,children:(0,Y.jsx)(`span`,{className:`dk-slider-fill`})}),(0,Y.jsx)(`span`,{className:`dk-slider-thumb`,children:(0,Y.jsx)(`span`,{className:`eu-slider-optical-plane`})})]}),(0,Y.jsx)(`input`,{ref:h,id:f,className:`dk-slider-input`,type:`range`,min:t,max:n,step:r,"aria-label":s?e:void 0,disabled:c,name:a,value:i,"aria-valuetext":o?v(i):void 0,onChange:e=>d(e.currentTarget.valueAsNumber)}),(0,Y.jsx)(`span`,{className:`eu-slider-hit`,"aria-hidden":`true`,children:(0,Y.jsx)(`span`,{className:`eu-glass-direction`})})]}),(0,Y.jsx)(`output`,{"aria-hidden":`true`,"data-min":v(t),"data-max":v(n),children:(0,Y.jsx)(`span`,{children:v(i)})})]})}function be(e){return(0,Y.jsx)(K,{variant:`ghost`,size:e[`aria-label`]?`icon`:`small`,...e})}var xe=(0,Y.jsx)(z,{className:`eu-toast-surface`,"aria-hidden":`true`,"data-eu-glass-static":``});function Se(e){return(0,Y.jsx)(p,{...e,Control:be,surface:xe})}function Ce({className:e,animationType:t=`shimmer`,...n}){return(0,Y.jsx)(`div`,{...n,className:e?O(`eu-glass-skeleton`,e):`eu-glass-skeleton`,"data-shimmer":t===`shimmer`||void 0,"aria-hidden":`true`})}var we=k(f(),1);function Q({children:e,className:t=``}){let n=(0,X.useRef)(null),[r,i]=(0,X.useState)(!1),{resolvedMode:a,reducedMotion:o}=D(),s=(0,X.useContext)(J);(0,X.useEffect)(()=>{if(typeof IntersectionObserver>`u`)return;let e=!1,t=()=>i(e&&!document.hidden),r=new IntersectionObserver(([n])=>{e=n.isIntersecting,t()},{threshold:.02});return n.current&&r.observe(n.current),document.addEventListener(`visibilitychange`,t),()=>{r.disconnect(),document.removeEventListener(`visibilitychange`,t)}},[]);function c(){let e=n.current;if(r||!e||document.hidden||typeof IntersectionObserver>`u`)return;let t=e.getBoundingClientRect();t.bottom>0&&t.top<innerHeight&&t.right>0&&t.left<innerWidth&&i(!0)}return(0,Y.jsx)(`div`,{ref:n,className:`eu-lg-stage `+t,onFocusCapture:c,onPointerEnter:r||o?void 0:e=>{e.pointerType===`mouse`&&!e.buttons&&(0,we.flushSync)(c)},children:(0,Y.jsx)(U,{mode:a,motion:o?`reduced`:`system`,effects:r,className:`eu-lg-theme`,children:s?(0,Y.jsx)(N,{getContainer:()=>s,children:(0,Y.jsx)(`div`,{className:`eu-lg-content`,children:e})}):(0,Y.jsx)(`div`,{className:`eu-lg-content`,children:e})})})}function Te({label:e,selected:t,onPress:n}){return(0,Y.jsx)(K,{size:`icon`,"aria-label":e,"aria-pressed":t,onPress:n,children:(0,Y.jsx)(i,{"data-eu-icon-action":`favorite`,size:16,className:`eu-show-favorite-icon`,"aria-hidden":`true`,fill:t?`currentColor`:`transparent`})})}function Ee(){let[e,t]=(0,X.useState)(!1),[r,i]=(0,X.useState)(!1),[o,s]=(0,X.useState)(!1),[c,l]=(0,X.useState)(``);function u(){t(!e),l(e?`已从项目移除`:`已添加到项目`)}function d(){s(!o),l(o?`已取消收藏`:`已收藏这个样式`)}function f(){i(!0),l(`更改已保存`)}function p(){t(!1),i(!1),s(!1),l(`已重置`)}return(0,Y.jsx)(Q,{children:(0,Y.jsxs)(`div`,{className:`eu-lg-button-stack`,children:[(0,Y.jsxs)(`div`,{children:[(0,Y.jsx)(K,{onPress:u,children:(0,Y.jsxs)(`span`,{className:`eu-lg-add-content`,children:[e?(0,Y.jsx)(x,{size:16}):(0,Y.jsx)(a,{"data-eu-icon-action":`add`,size:16,"aria-hidden":`true`}),(0,Y.jsx)(`span`,{children:e?`已添加`:`添加到项目`})]})}),(0,Y.jsx)(Te,{label:`收藏玻璃样式`,selected:o,onPress:d})]}),(0,Y.jsxs)(`div`,{children:[(0,Y.jsx)(K,{variant:`primary`,onPress:f,children:(0,Y.jsxs)(`span`,{className:`eu-lg-save-content`,children:[r?(0,Y.jsx)(x,{size:16}):(0,Y.jsx)(fe,{"data-eu-icon-action":`save`,size:16,"aria-hidden":`true`}),(0,Y.jsx)(`span`,{className:`eu-lg-save-label`,children:r?`已保存`:`保存更改`})]})}),(0,Y.jsxs)(K,{variant:`ghost`,onPress:p,children:[`重置`,(0,Y.jsx)(n,{size:14,"data-eu-icon-action":`reset`,"aria-hidden":`true`})]})]}),(0,Y.jsxs)(`div`,{children:[(0,Y.jsxs)(K,{size:`small`,isDisabled:!0,children:[(0,Y.jsx)(ue,{"data-eu-icon-passive":`locked`,"aria-hidden":`true`,size:13}),`不可用`]}),(0,Y.jsx)(`span`,{className:`eu-suite-sr`,role:`status`,children:c})]})]})})}function De(){let[e,t]=(0,X.useState)(`Ethen UI`);return(0,Y.jsx)(Q,{children:(0,Y.jsxs)(`div`,{className:`eu-lg-fields`,children:[(0,Y.jsx)(W,{className:`eu-lg-validating-field`,label:`项目名称`,value:e,onChange:e=>t(e.target.value),error:e.trim()?void 0:`请输入项目名称`}),(0,Y.jsx)(W,{label:`工作空间`,value:`Design collection`,readOnly:!0})]})})}function Oe(e){let[t,n]=(0,X.useState)(`午后退潮，浅滩露出一条白色的沙脊。`);return(0,Y.jsx)(R,{...e,label:`照片说明`,value:t,onChange:e=>n(e.target.value),characterLimit:80,placeholder:`写下拍摄时的故事`})}function ke(){let t=e(`secondary`);return(0,Y.jsx)(Q,{children:(0,Y.jsxs)(`div`,{className:`eu-example-note`,children:[(0,Y.jsx)(Oe,{...t.props}),(0,Y.jsx)(q,{label:`分享时附上说明`,defaultChecked:!0}),t.settings]})})}function Ae(){let[e,t]=(0,X.useState)(`灯塔下的海岸`);return(0,Y.jsx)(Q,{children:(0,Y.jsxs)(`div`,{className:`eu-example-editor`,children:[(0,Y.jsx)(`span`,{children:e}),(0,Y.jsx)(he,{label:`编辑照片说明`,trigger:(0,Y.jsx)(K,{children:`编辑说明`}),children:({close:n})=>(0,Y.jsxs)(`form`,{className:`eu-example-edit-form`,onSubmit:e=>{e.preventDefault(),t(String(new FormData(e.currentTarget).get(`caption`))),n()},children:[(0,Y.jsx)(R,{label:`照片说明`,name:`caption`,required:!0,maxLength:40,defaultValue:e}),(0,Y.jsx)(K,{variant:`primary`,type:`submit`,children:`保存说明`})]})})]})})}function je(){return(0,Y.jsx)(Q,{children:(0,Y.jsx)(Se,{historyDuration:3e5,children:(0,Y.jsx)(S,{Confirm:V,historyVariant:`secondary`})})})}function Me(){let[e,t]=(0,X.useState)(`original`);return(0,Y.jsx)(Q,{children:(0,Y.jsx)(`div`,{className:`eu-lg-fields`,children:(0,Y.jsxs)(I,{label:`导出画质`,value:e,onChange:e=>t(e.target.value),description:e===`original`?`保留全部细节`:e===`high`?`画质与体积平衡`:`适合快速分享`,children:[(0,Y.jsx)(`option`,{value:`original`,children:`原始画质`}),(0,Y.jsx)(`option`,{value:`high`,children:`高清 · 1080p`}),(0,Y.jsx)(`option`,{value:`compact`,children:`轻量 · 720p`})]})})})}function Ne(){let e=(0,X.useId)(),[t,n]=(0,X.useState)(!0),[r,i]=(0,X.useState)(!1),a=r?oe:ce;return(0,Y.jsx)(Q,{children:(0,Y.jsxs)(`div`,{className:`eu-lg-settings`,children:[(0,Y.jsxs)(`div`,{children:[(0,Y.jsxs)(`label`,{htmlFor:e+`-wifi`,children:[(0,Y.jsx)(me,{"data-eu-icon-state":`signal`,"data-on":t,"aria-hidden":`true`,size:17,children:(0,Y.jsx)(`path`,{className:`eu-signal-off`,d:`M3 3l18 18`})}),`无线连接`]}),(0,Y.jsx)(H,{id:e+`-wifi`,label:`无线连接`,checked:t,onCheckedChange:n})]}),(0,Y.jsxs)(`div`,{children:[(0,Y.jsxs)(`label`,{htmlFor:e+`-sync`,children:[(0,Y.jsx)(a,{"data-eu-icon-state":`sync`,"data-on":r,"aria-hidden":`true`,size:17}),`自动同步`]}),(0,Y.jsx)(H,{id:e+`-sync`,label:`自动同步`,checked:r,onCheckedChange:i})]}),(0,Y.jsxs)(`div`,{children:[(0,Y.jsxs)(`label`,{htmlFor:e+`-lock`,children:[(0,Y.jsx)(ue,{"data-eu-icon-passive":`locked`,"aria-hidden":`true`,size:17}),`锁定设置`]}),(0,Y.jsx)(H,{id:e+`-lock`,label:`锁定设置`,checked:!0,disabled:!0})]})]})})}function Pe(){let[e,t]=(0,X.useState)(64);return(0,Y.jsx)(Q,{children:(0,Y.jsxs)(`div`,{className:`eu-lg-range`,children:[(0,Y.jsx)(j,{kind:`volume`,size:19,value:e}),(0,Y.jsx)(ye,{hideLabel:!0,label:`音量`,value:e,onValueChange:t,unit:`%`}),(0,Y.jsxs)(`div`,{className:`eu-lg-range-presets`,children:[(0,Y.jsx)(K,{size:`small`,variant:`ghost`,onPress:()=>t(20),children:`轻声`}),(0,Y.jsx)(K,{size:`small`,variant:`ghost`,onPress:()=>t(64),children:`日常`}),(0,Y.jsx)(K,{size:`small`,variant:`ghost`,onPress:()=>t(90),children:`沉浸`})]})]})})}function Fe(){let[e,t]=(0,X.useState)(`week`);return(0,Y.jsx)(Q,{children:(0,Y.jsxs)(`div`,{className:`eu-lg-segmented-demo`,children:[(0,Y.jsx)(`div`,{className:`eu-lg-bars`,"aria-hidden":`true`,children:[.38,.7,.53,.95,.66,.86,.5].map((t,n)=>(0,Y.jsx)(`span`,{style:{height:(e===`day`?.65:e===`month`?1.12:1)*t*72+`px`}},n))}),(0,Y.jsx)(B,{label:`时间范围`,value:e,onChange:t,options:[{value:`day`,label:`日`},{value:`week`,label:`周`},{value:`month`,label:`月`}]})]})})}function Ie(){let[e,t]=(0,X.useState)(!1);return(0,Y.jsx)(Q,{children:(0,Y.jsxs)(z,{className:`eu-lg-surface-demo`,children:[(0,Y.jsxs)(`div`,{className:`eu-lg-surface-top`,children:[(0,Y.jsx)(`span`,{className:`eu-lg-monogram`,"aria-hidden":`true`,children:`E`}),(0,Y.jsx)(`strong`,{children:`Ethen UI`})]}),(0,Y.jsxs)(`div`,{className:`eu-lg-surface-bottom`,children:[(0,Y.jsxs)(`span`,{children:[(0,Y.jsx)(`i`,{}),`可协作`]}),(0,Y.jsx)(Te,{label:`收藏 Ethen UI`,selected:e,onPress:()=>t(e=>!e)})]})]})})}function Le(){let[e,t]=(0,X.useState)(`新的灵感`);return(0,Y.jsx)(Q,{children:(0,Y.jsx)(V,{trigger:(0,Y.jsxs)(Y.Fragment,{children:[(0,Y.jsx)(a,{"data-eu-icon-action":`add`,size:16,"aria-hidden":`true`}),`新建项目`]}),title:`新建项目`,closeLabel:`完成`,closeButtonLabel:`关闭新建项目`,children:(0,Y.jsxs)(`div`,{className:`eu-lg-dialog-form`,children:[(0,Y.jsx)(W,{label:`项目名称`,value:e,onChange:e=>t(e.target.value)}),(0,Y.jsxs)(I,{label:`可见范围`,defaultValue:`private`,children:[(0,Y.jsx)(`option`,{value:`private`,children:`仅自己可见`}),(0,Y.jsx)(`option`,{value:`team`,children:`团队可见`})]})]})})})}function Re(){let e=(0,X.useId)(),[t,n]=(0,X.useState)(!0),[r,i]=(0,X.useState)(72);return(0,Y.jsx)(Q,{children:(0,Y.jsx)(V,{variant:`sheet`,trigger:(0,Y.jsxs)(Y.Fragment,{children:[(0,Y.jsx)(c,{size:16,"data-eu-icon-action":`reveal`,"aria-hidden":`true`}),`打开侧边面板`]}),title:`外观与偏好`,children:(0,Y.jsxs)(`div`,{className:`eu-lg-dialog-form`,children:[(0,Y.jsxs)(I,{label:`语言`,defaultValue:`zh`,children:[(0,Y.jsx)(`option`,{value:`zh`,children:`简体中文`}),(0,Y.jsx)(`option`,{value:`en`,children:`English`})]}),(0,Y.jsx)(`div`,{className:`eu-lg-settings`,children:(0,Y.jsxs)(`div`,{children:[(0,Y.jsx)(`label`,{htmlFor:e,children:`自动同步`}),(0,Y.jsx)(H,{id:e,label:`面板自动同步`,checked:t,onCheckedChange:n})]})}),(0,Y.jsx)(ye,{label:`强度`,value:r,onValueChange:i,unit:`%`})]})})})}function ze(){let[e,t]=(0,X.useState)(``),n=$(`GlassTooltip, GlassButton`,`<GlassTooltip label="查看组件信息">
  <GlassButton aria-label="组件信息">信息</GlassButton>
</GlassTooltip>`);async function r(){try{await navigator.clipboard.writeText(n),t(`示例代码已复制`)}catch{t(`请在组件详情中选中代码复制`)}}function i(){let e=URL.createObjectURL(new Blob([n],{type:`text/plain;charset=utf-8`})),r=document.createElement(`a`);r.href=e,r.download=`GlassTooltip.tsx`,r.click(),setTimeout(()=>URL.revokeObjectURL(e),1e3),t(`已生成 GlassTooltip.tsx`)}return(0,Y.jsx)(Q,{children:(0,Y.jsxs)(`div`,{className:`eu-lg-tooltip-demo`,children:[(0,Y.jsx)(`div`,{className:`eu-lg-tooltips`,children:(0,Y.jsxs)(L,{children:[(0,Y.jsx)(G,{label:`复制示例代码到剪贴板`,children:(0,Y.jsx)(K,{size:`icon`,"aria-label":`复制`,onPress:r,children:e===`示例代码已复制`?(0,Y.jsx)(x,{size:18}):(0,Y.jsx)(b,{size:18,"data-eu-icon-action":`copy`,"aria-hidden":`true`})})}),(0,Y.jsx)(G,{label:`下载组件示例`,children:(0,Y.jsx)(K,{size:`icon`,"aria-label":`下载`,onPress:i,children:(0,Y.jsx)(_,{size:18,"data-eu-icon-action":`download`,"aria-hidden":`true`})})}),(0,Y.jsx)(G,{label:`查看组件信息`,children:(0,Y.jsx)(K,{size:`icon`,"aria-label":`组件信息`,onPress:()=>t(`提示支持鼠标悬停与键盘焦点`),children:(0,Y.jsx)(v,{"data-eu-icon-action":`info`,size:18,"aria-hidden":`true`})})})]})}),(0,Y.jsx)(`span`,{className:`eu-lg-state`,role:`status`,children:e})]})})}function $(e,t,n=``){let r=[`useId`,`useState`].filter(e=>n.includes(e+`(`));return(r.length?`import { `+r.join(`, `)+` } from 'react'
`:``)+`import { GlassTheme, type GlassThemeProps, `+e+` } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function Example({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
`+(n?n.split(`
`).map(e=>`  `+e).join(`
`)+`
`:``)+`  return (
    <GlassTheme mode={mode}>
`+t.split(`
`).map(e=>`      `+e).join(`
`)+`
    </GlassTheme>
  )
}`}function Be(){return(0,Y.jsx)(E,{Placeholder:Ce})}var Ve=[{id:`glass-buttons`,title:`按钮`,name:`GlassButton`,description:`透明镜片、边缘折射与轻微拖动回弹。`,source:`Ethen UI`,tags:[`button`,`按钮`,`操作`],Preview:Ee,code:$(`GlassButton`,`<GlassButton variant="primary" style={{ minInlineSize: "min(100%, 8em)" }}
  onPress={() => setSaved(!saved)}>
  {saved ? "已添加" : "添加到项目"}
</GlassButton>`,`const [saved, setSaved] = useState(false)`)},{id:`glass-fields`,title:`输入框`,name:`GlassField`,description:`可编辑、只读与错误状态，保持文字清晰。`,source:`Ethen UI`,tags:[`input`,`field`,`输入`,`表单`],Preview:De,code:$(`GlassField`,`<GlassField label="项目名称" value={name}
  onChange={event => setName(event.target.value)}
  error={!name.trim() ? "请输入项目名称" : undefined} />`,`const [name, setName] = useState("Ethen UI")`)},{id:`glass-select`,title:`下拉选择`,name:`GlassSelect`,description:`菜单是一块独立镜片，选中项不添加冗余圆点。`,source:`Ethen UI`,tags:[`select`,`下拉`,`菜单`,`选择`],Preview:Me,code:$(`GlassSelect`,`<GlassSelect label="导出画质" value={quality} description="选择输出图像的分辨率。"
  onChange={event => setQuality(event.target.value)}>
  <option value="original">原始画质</option>
  <option value="high">高清 · 1080p</option>
  <option value="compact">轻量 · 720p</option>
</GlassSelect>`,`const [quality, setQuality] = useState("original")`)},{id:`glass-switch`,title:`开关`,name:`GlassSwitch`,description:`清晰的开关状态与带弹性的拨动。`,source:`Ethen UI`,tags:[`switch`,`开关`,`设置`],Preview:Ne,code:$(`GlassSwitch`,`<div style={{ display: "flex", gap: 16, alignItems: "center" }}>
  <label htmlFor={switchId}>自动同步</label>
  <GlassSwitch id={switchId} label="自动同步" checked={sync} onCheckedChange={setSync} />
</div>`,`const switchId = useId()
const [sync, setSync] = useState(true)`)},{id:`glass-notes`,name:`GlassTextArea / GlassCheckbox`,title:`多行输入与复选`,description:`写下照片说明，选择分享时要附上的内容。`,source:`Ethen UI`,tags:[...l.TextArea,...l.Checkbox],Preview:ke,code:`import { GlassTheme, type GlassThemeProps, GlassTextArea, GlassCheckbox } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function PhotoNote({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  return <GlassTheme mode={mode}>
    <GlassTextArea name="note" label="照片说明" rows={3} characterLimit={80} resize="both" counterMode="always" />
    <GlassCheckbox label="分享时附上说明" name="share" defaultChecked />
  </GlassTheme>
}`},{id:`glass-slider`,title:`滑块`,name:`GlassSlider`,description:`按住镜片时更清透，拖动时保持一致取样。`,source:`Ethen UI`,tags:[`slider`,`range`,`滑块`,`音量`],Preview:Pe,code:$(`GlassSlider`,`<GlassSlider hideLabel label="音量" value={value} onValueChange={setValue}
  min={0} max={100} step={1} unit="%" />`,`const [value, setValue] = useState(64)`)},{id:`glass-segmented`,title:`分段选择`,name:`GlassSegmented`,description:`一块连续镜片跟随选项移动，方向键可以切换。`,source:`Ethen UI`,tags:[`segmented`,`分段`,`互斥`,`选中层`],Preview:Fe,code:$(`GlassSegmented`,`<GlassSegmented label="时间范围" value={value} onChange={setValue}
  options={[
    { value: "day", label: "日" },
    { value: "week", label: "周" },
    { value: "month", label: "月" },
  ]} />`,`const [value, setValue] = useState("week")`)},{id:`glass-tabs`,name:`GlassTabs`,title:`标签页`,description:`在最近、浏览和收藏三个内容面板间切换。`,source:`Ethen UI`,tags:[...l.Tabs],Preview:()=>(0,Y.jsx)(Q,{children:(0,Y.jsxs)(`div`,{className:`eu-show-workspace`,children:[(0,Y.jsx)(z,{"aria-hidden":`true`,"data-eu-glass-static":``,className:`eu-show-file-shelf`}),(0,Y.jsx)(ge,{className:`eu-show-tabs-demo`,label:`创作方式`,items:m})]})}),code:`import { GlassTheme, type GlassThemeProps, GlassTabs } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function Workspace({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  return <GlassTheme mode={mode}>
    <GlassTabs label="创作方式" items={[
      { value: 'recent', label: '最近', content: '组件规范' },
      { value: 'explore', label: '浏览', content: '颜色与间距' },
      { value: 'saved', label: '收藏', content: '交互细节' },
    ]} />
  </GlassTheme>
}`},{id:`glass-surface`,title:`卡片`,name:`GlassSurface`,description:`保留原库的边缘折射、指针光层和按压形变。`,source:`Ethen UI`,tags:[`card`,`surface`,`卡片`,`材质`],Preview:Ie,code:$(`GlassSurface`,`<GlassSurface style={{ padding: 24, width: 280 }}>
  <h3>Ethen UI</h3>
  <p>灵感随时可得</p>
</GlassSurface>`)},{id:`glass-dialog`,title:`模态弹窗`,name:`GlassDialog`,description:`进入与退出时持续显示玻璃材质，支持 Esc 和焦点返回。`,source:`Ethen UI`,tags:[`dialog`,`modal`,`弹窗`,`浮层`],Preview:Le,code:$(`GlassDialog, GlassField`,`<GlassDialog trigger="新建项目" title="新建项目" closeLabel="完成" closeButtonLabel="关闭新建项目">
  <GlassField label="项目名称" defaultValue="新的灵感" />
</GlassDialog>`)},{id:`glass-sheet`,title:`浮动抽屉`,name:`GlassDialog · sheet`,description:`四边留空、四角圆角，面板内容可以独立滚动。`,source:`Ethen UI`,tags:[`drawer`,`sheet`,`抽屉`,`侧边`,`面板`],Preview:Re,code:$(`GlassDialog, GlassSlider`,`<GlassDialog variant="sheet" trigger="打开偏好" title="外观与偏好">
  <GlassSlider label="强度" value={value} onValueChange={setValue} unit="%" />
</GlassDialog>`,`const [value, setValue] = useState(72)`)},{id:`glass-popover`,name:`GlassPopover`,title:`交互浮层`,description:`在原处编辑并保存说明，按 Escape 放弃修改。`,source:`Ethen UI`,tags:[...l.Popover],Preview:Ae,code:`import { useState } from 'react'
import { GlassTheme, type GlassThemeProps, GlassButton, GlassPopover, GlassTextArea } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function Caption({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  const [caption, setCaption] = useState('灯塔下的海岸')
  return <GlassTheme mode={mode}>
    <p>{caption}</p>
    <GlassPopover label="编辑照片说明" trigger={<GlassButton>编辑说明</GlassButton>}>
      {({ close }) => <form onSubmit={event => {
        event.preventDefault()
        setCaption(String(new FormData(event.currentTarget).get('caption')))
        close()
      }}>
        <GlassTextArea label="照片说明" name="caption" defaultValue={caption} required maxLength={40} />
        <GlassButton type="submit" variant="primary">保存说明</GlassButton>
      </form>}
    </GlassPopover>
  </GlassTheme>
}`},{id:`glass-tooltip`,title:`提示`,name:`GlassTooltip`,description:`轻量玻璃提示，悬停或键盘聚焦时出现。`,source:`Ethen UI`,tags:[`tooltip`,`提示`,`悬停`],Preview:ze,code:$(`GlassTooltip, GlassButton`,`<GlassTooltip label="查看组件信息">
  <GlassButton aria-label="组件信息">信息</GlassButton>
</GlassTooltip>`)},{id:`glass-toast`,name:`GlassToastProvider`,title:`确认与通知`,description:`归档前先确认，试试连续收藏和置顶，再展开通知或查看记录。`,source:`Ethen UI`,tags:[...l.ToastProvider,...l.DialogPanel,`GlassDialog`,`useGlassToast`,`useGlassToastHistory`],Preview:je,code:`import { useState } from 'react'
import { GlassTheme, type GlassThemeProps, GlassButton, GlassDialog, GlassToastProvider, useGlassToast, useGlassToastHistory } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

function AlbumAction() {
  const [open, setOpen] = useState(false)
  const [archived, setArchived] = useState<string>()
  const toast = useGlassToast()
  const history = useGlassToastHistory()
  function restore() {
    setArchived(undefined)
    toast.add({ title: '已恢复「海岸」', tone: 'success' })
  }
  function archive() {
    setOpen(false)
    setArchived(toast.add({ title: '已归档「海岸」', tone: 'success', timeout: 8000,
      action: { label: '撤销', onPress: restore } }))
  }
  return <>
    <GlassButton onPress={() => {
      if (!archived) return setOpen(true)
      toast.close(archived)
      restore()
    }}>
      {archived ? '恢复影集' : '归档影集'}
    </GlassButton>
    {history.length > 0 && <details>
      <summary>通知记录 · {history.length}</summary>
      <ol>{history.map(item => <li key={item.id}>{item.title}</li>)}</ol>
    </details>}
    <GlassDialog role="alertdialog" title="归档「海岸」？"
      description="影集将移出最近列表，照片仍会保留。"
      open={open} onOpenChange={setOpen} actions={<>
        <GlassButton variant="primary" onPress={archive}>归档</GlassButton>
      </>} />
  </>
}

export function PhotoArchive({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  return <GlassTheme mode={mode}>
    <GlassToastProvider historyDuration={300_000}><AlbumAction /></GlassToastProvider>
  </GlassTheme>
}`},{id:`glass-skeleton`,title:`骨架加载`,name:`GlassSkeleton`,description:`低对比度软扫光，静态模式保留玻璃色的占位形状。`,source:`Ethen UI`,tags:[`骨架`,`加载`,`占位`,`skeleton`],Preview:Be,code:$(`GlassSkeleton`,`<section aria-label="封面" aria-busy="true">
  <GlassSkeleton style={{ width: 68, height: 68, borderRadius: 9 }} />
</section>`)},{id:`glass-menu`,name:`GlassActionMenu`,title:`操作菜单`,description:`点更多或右键点击照片。键盘聚焦照片后按 Shift + F10。`,source:`Ethen UI`,tags:[...l.ActionMenu,...l.ContextMenu,`GlassContextMenu`],Preview:()=>(0,Y.jsx)(Q,{children:(0,Y.jsx)(h,{})}),code:`import { useState } from 'react'
import { GlassTheme, type GlassThemeProps, GlassActionMenu, GlassContextMenu, GlassButton } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function PhotoActions({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  const [saved, setSaved] = useState(false)
  const actions = {
    label: '照片操作',
    items: [{ id: 'star', label: saved ? '取消收藏' : '收藏照片' }],
    onAction: () => setSaved(value => !value),
  }
  return <GlassTheme mode={mode}>
    <GlassContextMenu {...actions}>{saved ? '已收藏浅滩' : '浅滩'}</GlassContextMenu>
    <GlassActionMenu {...actions} trigger={<GlassButton>更多</GlassButton>} />
  </GlassTheme>
}`},{id:`glass-table`,name:`GlassDataTable`,title:`数据表格`,description:`按列排序，选择的影集在重新排序后仍保持勾选。`,source:`Ethen UI`,tags:l.DataTable,Preview:()=>(0,Y.jsx)(Q,{children:(0,Y.jsx)(t,{})}),stageClassName:`eu-show-table`,code:`import { useState } from 'react'
import { GlassTheme, type GlassThemeProps, GlassDataTable } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function AlbumsTable({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  const rows = [{ id: 'a', name: '山野', count: 18 }, { id: 'b', name: '海岸', count: 7 }]
  const [keys, setKeys] = useState<string[]>([])
  return <GlassTheme mode={mode}>
    <GlassDataTable label="影集" defaultSort={{ column: 'album' }} rows={rows} getRowKey={row => row.id}
      getRowLabel={row => row.name} selectOnRowClick selectedKeys={keys} onSelectionChange={setKeys}
      columns={[
        { id: 'album', label: '影集', render: row => row.name, compare: (a, b) => a.name.localeCompare(b.name, 'zh-CN') },
        { id: 'size', label: '张数', isQuantity: true, render: row => row.count, compare: (a, b) => a.count - b.count },
      ]} />
  </GlassTheme>
}`},{id:`glass-dates`,name:`GlassDatePicker`,title:`日历与日期选择`,description:`可直接键入年月日，或用方向键在月历上选取日期。`,source:`Ethen UI`,tags:[...l.DatePicker,...l.Calendar,`GlassCalendar`],Preview:({enlarged:e})=>(0,Y.jsx)(Q,{children:(0,Y.jsx)(M,{enlarged:e,Tearoff:z})}),code:`import { useState } from 'react'
import { GlassTheme, type GlassThemeProps, GlassCalendar, GlassDatePicker } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function Schedule({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  const [date, setDate] = useState<string | null>(() => {
    const now = new Date()
    return new Date(now.getTime() - now.getTimezoneOffset() * 60_000).toISOString().slice(0, 10)
  })
  return <GlassTheme mode={mode}>
    <GlassDatePicker label="展览日期" name="opening" value={date} onChange={setDate} />
    <GlassCalendar label="展览月历" value={date} onChange={setDate} />
  </GlassTheme>
}`},{id:`glass-scroll`,name:`GlassScrollArea`,title:`滚动区域`,description:`在限定高度内浏览影集，支持键盘与拖动滚动条。`,source:`Ethen UI`,tags:[...l.ScrollArea],Preview:()=>(0,Y.jsx)(Q,{children:(0,Y.jsx)(P,{})}),code:`import { GlassTheme, type GlassThemeProps, GlassScrollArea } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function RecentAlbums({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  const albums = ['山野', '海岸', '林间', '风口', '薄雾', '雪线', '云海', '潮汐', '灯塔']
  return <GlassTheme mode={mode}>
    <GlassScrollArea label="最近影集" className="eu-scroll-fade" style={{ maxHeight: 148 }}>
      {albums.map(name => <p key={name}>{name}</p>)}
    </GlassScrollArea>
  </GlassTheme>
}`},{id:`glass-navigation`,name:`GlassPagination`,title:`分页导航`,description:`返回上级影集，按页浏览照片，用键帽提示键盘操作。`,source:`Ethen UI`,tags:[`面包屑`,`路径`,`导航`,`快捷键`,`键帽`,`GlassBreadcrumb`,`GlassKbd`,`pagination`],Preview:()=>(0,Y.jsx)(Q,{children:(0,Y.jsx)(F,{glass:!0})}),code:`import { useState } from 'react'
import { GlassTheme, type GlassThemeProps, GlassBreadcrumb, GlassPagination, GlassKbd } from '@ethengod/ui/glass'
import '@ethengod/ui/glass.css'

export function Album({ mode }: Pick<GlassThemeProps, 'mode'> = {}) {
  const [page, setPage] = useState(1)
  const photos = ['云海', '雪线', '林间', '薄雾']
  return <GlassTheme mode={mode}>
    <GlassBreadcrumb ancestors={[{ label: '影集', href: '/albums' }]} current="山野" />
    <p role="status">{photos[page - 1]}</p>
    <GlassPagination page={page} pageCount={photos.length} onPageChange={setPage} />
    <p><GlassKbd>Tab</GlassKbd> 移动焦点 <GlassKbd>Enter</GlassKbd> 确认</p>
  </GlassTheme>
}`}];function He(e){return(0,Y.jsx)(T,{...e,library:`glass`,items:Ve})}export{He as default,Ve as glassDemos};