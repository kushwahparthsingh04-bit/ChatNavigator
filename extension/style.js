"use strict";
CN.css = `
:host{all:initial!important}
*{box-sizing:border-box}
[hidden]{display:none!important}
section{
 --paper:#fff;--ink:#192b32;--soft:#f2f6f7;--quiet:#53666c;--rule:#dce5e8;
 --wash:color-mix(in srgb,var(--accent) 11%,var(--paper));
 --strong:color-mix(in srgb,var(--accent) 25%,var(--ink));
 font:13px/1.4 system-ui,sans-serif;letter-spacing:normal;color:var(--ink);background:var(--paper);
 border:1px solid var(--rule);border-radius:17px;position:fixed;z-index:2147483646;
 display:var(--chatnavigator-mounted,none);flex-direction:column;overflow:hidden;direction:ltr;text-align:left;
 box-shadow:0 9px 35px #142c3824,0 2px 5px #142c3812;color-scheme:light;
}
section.dark{--paper:#182228;--ink:#f4f9f9;--soft:#222f36;--quiet:#b2c4cb;--rule:#3b4b53;color-scheme:dark}
header,footer,.bar,.entry,.colors,.actions{display:flex;align-items:center;gap:5px}
header{padding:9px 10px 6px;cursor:move;touch-action:none;user-select:none}
strong{font-size:14px;letter-spacing:-.35px;flex:1}
svg{width:17px;height:17px;display:block;flex:none}
.mark{border-radius:9px;display:grid;place-items:center;width:29px;height:29px;color:var(--on);background:var(--accent)}
button,input,select{font:inherit;color:inherit;border:0;margin:0;min-width:0;border-radius:8px;background:transparent}
button,select{cursor:pointer}
button{display:inline-flex;gap:6px;align-items:center;justify-content:center;padding:6px;min-height:29px;flex-shrink:0}
button:hover,button[aria-pressed=true],select:hover{background:var(--wash);color:var(--strong)}
button:disabled{opacity:.45;cursor:default}
:focus-visible{outline:2px solid var(--ink);outline-offset:-2px}
.bar{padding:3px 7px 3px 10px;background:var(--soft);margin:4px 11px 7px;border-radius:10px;color:var(--quiet)}
.bar input{width:0;flex:1;padding:6px 2px;color:var(--ink)}
.bar:focus-within{box-shadow:inset 0 0 0 2px var(--strong)}
.bar input:focus{outline:none}
output{font-size:11px;font-variant-numeric:tabular-nums}
.list,.page{flex:1;overflow:auto;min-height:0;overscroll-behavior:contain;scrollbar-width:thin;position:relative}
.list{margin:0 5px}
.space{position:relative}
.entry{position:absolute;left:0;right:0;border-radius:10px;padding:4px;gap:1px}
.entry:hover,.entry:focus-within,.current{background:var(--wash)}
.jump{min-width:0;flex:1;justify-content:flex-start;text-align:start;gap:9px;padding:5px;height:100%}
.num{font:600 11px ui-monospace,monospace;color:var(--strong);min-width:21px;text-align:center}
.text{min-width:0;display:block}
.text span,.text small{display:block;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
small,.copy,.status{color:var(--quiet);font-size:12px}
small{margin-top:3px}
.copy{width:28px}
.copy svg{width:15px;height:15px}
.status{padding:7px 13px;border-top:1px solid var(--rule);line-height:1.25;max-height:58px;overflow:auto}
footer{padding:0 11px 10px;gap:8px}
footer button,.actions button{background:var(--soft);font-weight:550;flex:1}
.primary,.primary:hover{background:var(--accent);color:var(--on)}
.primary:hover{filter:brightness(.92)}
.grip{position:absolute;bottom:0;right:0;width:14px;min-height:14px;border-radius:0;cursor:nwse-resize;touch-action:none;padding:0;background:linear-gradient(135deg,transparent 40%,var(--quiet) 43% 48%,transparent 51%)}
.page{padding:4px 13px 12px}
h2{font-size:15px;margin:7px 0 12px}
label{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:6px 0}
select,.hex,.actions button{padding:7px;background:var(--soft)}
.colors{justify-content:space-between;margin:10px 0}
.colors button{width:26px;min-height:26px;border:1px solid var(--quiet);border-radius:50%}
.colors button:focus-visible,.colors button[aria-pressed=true]{outline-offset:2px;outline:2px solid var(--ink)}
input[type=range]{flex:1;accent-color:var(--strong)}
.hex{width:94px;font:13px monospace}
input[type=checkbox]{width:17px;height:17px;accent-color:var(--strong)}
.actions{margin:8px 0}
.pill{border-radius:14px;padding:3px}
.pill button{height:100%;padding:3px;gap:5px;font-weight:650}
.empty{padding:20px 15px;color:var(--quiet)}
@media(forced-colors:active){button{border:1px solid ButtonText}}
`;
