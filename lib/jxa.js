/** JXA scripts for macOS. No external dependencies, no network access. */

export const STATUS_MARKER = '__PLAYTEST_STATUS__';
export const FOCUS_MARKER = '__PLAYTEST_FOCUS__';
export const RESULT_MARKER = '__PLAYTEST_RESULT__';

export function buildStatusScript() {
  return [
    "ObjC.import('Cocoa');",
    "ObjC.import('ApplicationServices');",
    "function u(v){try{return ObjC.unwrap(v);}catch(e){return v==null?'':String(v);}}",
    "var ws=$.NSWorkspace.sharedWorkspace;",
    "var f=ws.frontmostApplication;",
    "var front=f?{name:u(f.localizedName),bundleId:u(f.bundleIdentifier),pid:Number(f.processIdentifier)}:null;",
    "var apps=ws.runningApplications; var out=[];",
    "for(var i=0;i<apps.count;i++){var a=apps.objectAtIndex(i); var pid=Number(a.processIdentifier); if(pid>0 && Number(a.activationPolicy)===0) out.push({name:u(a.localizedName),bundleId:u(a.bundleIdentifier),pid:pid});}",
    "out.sort(function(a,b){return String(a.name).localeCompare(String(b.name));});",
    "var ss=$.NSScreen.screens; var displays=[];",
    "for(var j=0;j<Math.min(ss.count,4);j++){var fr=ss.objectAtIndex(j).frame; displays.push({width:Number(fr.size.width),height:Number(fr.size.height)});}",
    "var ax=typeof $.AXIsProcessTrusted==='function'?Boolean($.AXIsProcessTrusted()):null;",
    "console.log('__PLAYTEST_STATUS__'+JSON.stringify({platform:'macos',accessibility:ax,frontmost:front,displays:displays,runningApps:out.slice(0,80)}));",
  ].join('\n') + '\n';
}

export function buildMacroScript({ appQuery, events }) {
  const query = JSON.stringify(String(appQuery));
  const steps = JSON.stringify(events);
  return [
    "ObjC.import('Cocoa');",
    "ObjC.import('ApplicationServices');",
    'var appQuery=' + query + ';',
    'var steps=' + steps + ';',
    "function u(v){try{return ObjC.unwrap(v);}catch(e){return v==null?'':String(v);}}",
    "function sleep(ms){if(ms>0)$.NSThread.sleepForTimeInterval(ms/1000);}",
    "function appInfo(a){return {name:u(a.localizedName),bundleId:u(a.bundleIdentifier),pid:Number(a.processIdentifier)};}",
    "var ws=$.NSWorkspace.sharedWorkspace;",
    "var list=[]; var apps=ws.runningApplications;",
    "for(var i=0;i<apps.count;i++){var a=apps.objectAtIndex(i); var pid=Number(a.processIdentifier); if(pid>0)list.push({app:a,name:String(u(a.localizedName)||''),bundleId:String(u(a.bundleIdentifier)||''),pid:pid,policy:Number(a.activationPolicy)});}",
    "var q=String(appQuery).toLowerCase();",
    "var exact=list.filter(function(x){return x.name.toLowerCase()===q || x.bundleId.toLowerCase()===q;});",
    "var chosen=exact.length?exact:list.filter(function(x){return x.name.toLowerCase().indexOf(q)!==-1 || x.bundleId.toLowerCase().indexOf(q)!==-1;});",
    "if(chosen.length===0)throw new Error('Application not running: '+appQuery+'. Running GUI apps: '+list.filter(function(x){return x.policy===0;}).slice(0,30).map(function(x){return x.name;}).join(', '));",
    "if(chosen.length>1)throw new Error('Ambiguous application '+appQuery+': '+chosen.map(function(x){return x.name+' ('+x.bundleId+')';}).join(', ')+'. Use the bundle id.');",
    "var target=chosen[0].app; target.activateWithOptions($.NSApplicationActivateIgnoringOtherApps);",
    "var frontOk=false; for(var attempt=0;attempt<25;attempt++){sleep(100); var f=ws.frontmostApplication; if(f && Number(f.processIdentifier)===chosen[0].pid){frontOk=true;break;}}",
    "if(!frontOk){var cur=ws.frontmostApplication; throw new Error('Could not bring '+chosen[0].name+' to the front (frontmost: '+(cur?u(cur.localizedName):'none')+')');}",
    "console.log('__PLAYTEST_FOCUS__'+JSON.stringify(appInfo(target)));",
    "var source=$.CGEventSourceCreate($.kCGEventSourceStateHIDSystemState);",
    "var MOD_FLAGS={}; MOD_FLAGS[56]=$.kCGEventFlagMaskShift; MOD_FLAGS[60]=$.kCGEventFlagMaskShift; MOD_FLAGS[59]=$.kCGEventFlagMaskControl; MOD_FLAGS[62]=$.kCGEventFlagMaskControl; MOD_FLAGS[58]=$.kCGEventFlagMaskAlternate; MOD_FLAGS[61]=$.kCGEventFlagMaskAlternate; MOD_FLAGS[55]=$.kCGEventFlagMaskCommand; MOD_FLAGS[54]=$.kCGEventFlagMaskCommand;",
    "var heldMods={}; var heldKeys={}; var heldButtons={};",
    "function flagsNow(){var f=0; for(var k in heldMods){if(heldMods[k])f=f|MOD_FLAGS[k];} return f;}",
    "function keyEvent(code,down){if(MOD_FLAGS[code]!==undefined){if(down)heldMods[code]=true; else delete heldMods[code];} if(down)heldKeys[code]=true; else delete heldKeys[code]; var ev=$.CGEventCreateKeyboardEvent(source,code,down); if(!ev)throw new Error('Could not create keyboard event for key code '+code); $.CGEventSetFlags(ev,flagsNow()); $.CGEventPost($.kCGHIDEventTap,ev);}",
    "function pointNow(){var ev=$.CGEventCreate($()); var p=$.CGEventGetLocation(ev); return {x:Number(p.x),y:Number(p.y)};}",
    "function mouseDownType(button){return button==='right'?$.kCGEventRightMouseDown:(button==='middle'?$.kCGEventOtherMouseDown:$.kCGEventLeftMouseDown);}",
    "function mouseUpType(button){return button==='right'?$.kCGEventRightMouseUp:(button==='middle'?$.kCGEventOtherMouseUp:$.kCGEventLeftMouseUp);}",
    "function mouseButton(button,down){var p=pointNow(); var ev=$.CGEventCreateMouseEvent(source,down?mouseDownType(button):mouseUpType(button),$.CGPointMake(p.x,p.y),button==='right'?1:(button==='middle'?2:0)); if(!ev)throw new Error('Could not create mouse event'); $.CGEventSetFlags(ev,flagsNow()); $.CGEventPost($.kCGHIDEventTap,ev); if(down)heldButtons[button]=true; else delete heldButtons[button];}",
    "function moveMouse(dx,dy,durationMs,n){var p=pointNow(); var sx=p.x,sy=p.y; for(var i=1;i<=n;i++){var ev=$.CGEventCreateMouseEvent(source,$.kCGEventMouseMoved,$.CGPointMake(sx+dx*i/n,sy+dy*i/n),0); if(!ev)throw new Error('Could not create mouse move event'); $.CGEventSetFlags(ev,flagsNow()); $.CGEventPost($.kCGHIDEventTap,ev); if(i<n)sleep(durationMs/n);}}",
    "var startedAt=Date.now();",
    "try{",
    "for(var s=0;s<steps.length;s++){var step=steps[s];",
    " if(step.type==='wait'){sleep(step.ms);}",
    " else if(step.type==='keyDown'){keyEvent(step.code,true);}",
    " else if(step.type==='keyUp'){keyEvent(step.code,false);}",
    " else if(step.type==='tap'){keyEvent(step.code,true); sleep(step.holdMs); keyEvent(step.code,false);}",
    " else if(step.type==='mouseMove'){moveMouse(step.dx,step.dy,step.durationMs,step.steps);}",
    " else if(step.type==='mouseDown'){mouseButton(step.button,true);}",
    " else if(step.type==='mouseUp'){mouseButton(step.button,false);}",
    " else if(step.type==='click'){mouseButton(step.button,true); sleep(step.holdMs); mouseButton(step.button,false);}",
    " else if(step.type==='scroll'){var se=$.CGEventCreateScrollWheelEvent(source,$.kCGScrollEventUnitLine,1,step.dy); if(!se)throw new Error('Could not create scroll event'); $.CGEventSetFlags(se,flagsNow()); $.CGEventPost($.kCGHIDEventTap,se);}",
    " else throw new Error('Unknown compiled step '+step.type);",
    "}",
    "} finally { for(var kc in heldKeys){if(heldKeys[kc])keyEvent(Number(kc),false);} for(var bc in heldButtons){if(heldButtons[bc])mouseButton(bc,false);} }",
    "console.log('__PLAYTEST_RESULT__'+JSON.stringify({app:appInfo(target),elapsedMs:Date.now()-startedAt,events:steps.length}));",
  ].join('\n') + '\n';
}
