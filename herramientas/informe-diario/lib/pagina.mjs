// Página del archivo (GET <base>/) y barra superior de cada informe. «base» es la ruta donde el hub monta la
// herramienta (/informe-diario); todos los enlaces y llamadas a la API la llevan delante. HTML autocontenido, con la misma tipografía y
// colores que el informe: Barlow Condensed para titulares y cifras, IBM Plex Sans para el texto, azul MD de acento.

const FUENTES = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;1,400&display=swap">`;

/** Barra que la web añade encima de cada informe (no sale al imprimir). */
export function barraInforme(fecha, imprimir, base = "") {
  return `<style>
.barra{position:sticky;top:0;z-index:5;display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;margin:0 calc(-1*max(16px,env(safe-area-inset-right,0px))) 0 calc(-1*max(16px,env(safe-area-inset-left,0px)));padding:8px max(16px,env(safe-area-inset-right,0px)) 8px max(16px,env(safe-area-inset-left,0px));background:var(--panel);border-bottom:1px solid var(--line);font-size:13.5px}
.barra a,.barra button{font:inherit;color:var(--fg);background:var(--chip);border:1px solid var(--line);border-radius:5px;padding:6px 11px;cursor:pointer;text-decoration:none}
.barra a:hover,.barra button:hover{border-color:var(--accent);text-decoration:none}
.barra .pri{background:var(--accent);border-color:var(--accent);color:#fff}
.barra .sep{flex:1}
@media print{.barra{display:none}}
</style>
<nav class="barra" aria-label="Acciones del informe">
  <a href="/">⌂ Herramientas</a><a href="${base}/">← Archivo</a><span class="sep"></span>
  <button type="button" class="pri" onclick="window.print()">Guardar PDF</button>
  <a href="${base}/informe/${fecha}.md" target="_blank" rel="noopener">Markdown</a>
  <button type="button" data-copia="${base}/informe/${fecha}.datos.txt">Copiar datos</button>
  <button type="button" data-copia="${base}/informe/${fecha}.txt">Copiar correo</button>
</nav>
<script>
function copiar(b){var u=b.dataset.copia,t0=b.textContent;fetch(u).then(function(r){return r.text()}).then(function(t){return navigator.clipboard.writeText(t)}).then(function(){b.textContent="Copiado";setTimeout(function(){b.textContent=t0},1800)}).catch(function(){window.open(u,"_blank")})}
document.addEventListener("click",function(ev){var b=ev.target.closest("button[data-copia]");if(b)copiar(b)});
${imprimir ? 'window.addEventListener("load",function(){(document.fonts&&document.fonts.ready||Promise.resolve()).then(function(){setTimeout(function(){window.print()},300)})});' : ""}
</script>`;
}

export const pagina = (base = "") => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Informes diarios · Mundo Deportivo</title>
${FUENTES}
<style>
:root{--bg:#f6f6f3;--panel:#ffffff;--fg:#17202b;--muted:#5b6673;--line:#dfe3e8;--accent:#1d4f91;--accent-soft:#e7eef9;--pos:#1e7a4a;--neg:#b42318;--warn-bg:#fdf1e3;--warn-fg:#8a4b0c;--ok-bg:#e4f4ea;--ok-fg:#1e6b43;--chip:#eef1f4;--font-d:"Barlow Condensed","Arial Narrow",sans-serif;--font-b:"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif}
@media (prefers-color-scheme: dark){:root{--bg:#121619;--panel:#1a2026;--fg:#e8ecef;--muted:#9aa5b1;--line:#2b343d;--accent:#6b96d9;--accent-soft:#1f2c3f;--pos:#5fc48b;--neg:#f0786b;--warn-bg:#3a2a14;--warn-fg:#f1c68a;--ok-bg:#163424;--ok-fg:#9ad8b3;--chip:#262e36;color-scheme:dark}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font-family:var(--font-b);font-size:15px;line-height:1.45;padding:0 max(16px,env(safe-area-inset-right,0px)) 56px max(16px,env(safe-area-inset-left,0px))}
.wrap{max-width:1080px;margin:0 auto;display:grid;gap:26px}.wrap>*{min-width:0}
header{padding-block:28px 14px;border-bottom:3px solid var(--accent)}
h1{font-family:var(--font-d);font-weight:700;font-size:clamp(30px,5vw,44px);line-height:1;margin:0;text-wrap:balance}
h1 small{display:block;font-size:.42em;font-weight:600;color:var(--accent);letter-spacing:.12em;text-transform:uppercase;margin-bottom:6px}
header p{margin:8px 0 0;color:var(--muted);font-size:13.5px;max-width:72ch}
header p.hub{margin:0 0 10px;font-size:13px}header p.hub a{color:var(--accent);text-decoration:none;font-weight:600}header p.hub a:hover{text-decoration:underline}
h2{font-family:var(--font-d);font-weight:600;font-size:26px;margin:0 0 12px;display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px}
h2 .sub{font-family:var(--font-b);font-size:13px;font-weight:400;color:var(--muted)}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:16px}
.form{display:flex;flex-wrap:wrap;gap:12px 14px;align-items:flex-end}
label.campo{display:grid;gap:4px;font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);font-weight:600}
input[type=date]{font:inherit;font-size:15px;letter-spacing:0;text-transform:none;font-weight:400;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:5px;padding:8px 10px;min-height:40px}
button,a.btn{font:inherit;color:var(--fg);background:var(--chip);border:1px solid var(--line);border-radius:5px;padding:6px 11px;cursor:pointer;text-decoration:none;white-space:nowrap}
button:hover,a.btn:hover{border-color:var(--accent)}
button.pri{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600;padding:9px 18px;min-height:40px}
button:disabled{opacity:.55;cursor:default}
label.chk{display:flex;gap:7px;align-items:center;font-size:13.5px;color:var(--muted);min-height:40px}
.estado{margin-top:14px;font-size:14px;display:grid;gap:8px}
.estado:empty{display:none}
.linea{display:flex;flex-wrap:wrap;gap:4px 10px;align-items:baseline}
.pill{display:inline-block;font-size:12px;padding:2px 9px;border-radius:3px;font-weight:600}
.pill.run{background:var(--accent-soft);color:var(--accent)}.pill.ok{background:var(--ok-bg);color:var(--ok-fg)}.pill.err{background:var(--warn-bg);color:var(--warn-fg)}
.barra-p{height:6px;background:var(--chip);border-radius:3px;overflow:hidden}.barra-p i{display:block;height:100%;background:var(--accent);border-radius:3px;transition:width .6s}
.muted{color:var(--muted)}
.faltan{margin-top:14px;padding-top:12px;border-top:1px solid var(--line);font-size:13.5px;display:flex;flex-wrap:wrap;gap:6px 8px;align-items:center}
.faltan button{font-size:13px;padding:4px 10px}
.tw{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:14px}
th{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600;text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
td{padding:10px;border-bottom:1px solid var(--line);vertical-align:baseline}
td:last-child{width:1%}
.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
td.dia a{font-family:var(--font-d);font-size:20px;font-weight:600;color:var(--fg);text-decoration:none;text-transform:capitalize;white-space:nowrap}
td.dia a:hover{color:var(--accent)}
td.dia .not{font-size:12.5px;color:var(--muted);margin-top:2px;max-width:46ch}
.cifra{font-family:var(--font-d);font-size:20px;font-weight:600}
.d{font-weight:600;font-size:13px}.d.pos{color:var(--pos)}.d.neg{color:var(--neg)}.d.neu{color:var(--muted)}
.acc{display:flex;gap:6px;justify-content:flex-end}
.acc button,.acc a.btn{font-size:13px}
tr.det td{background:var(--bg);padding:12px 14px}
.dir{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:6px}
.dir li{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:baseline;font-size:13.5px}
.dir li.fuera .t{text-decoration:line-through;color:var(--muted)}
.dir a{color:inherit;text-decoration:none}.dir a:hover{text-decoration:underline}
.estado a{color:var(--accent);font-weight:600}
.dir .pv{font-variant-numeric:tabular-nums;color:var(--muted);white-space:nowrap}
.vacio{color:var(--muted);margin:0}
.pie{font-size:13px;color:var(--muted);border-top:1px solid var(--line);padding-top:12px}.pie p{margin:4px 0;max-width:80ch}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media (max-width:980px){.acc{flex-wrap:wrap}td:last-child{width:auto}}
@media (max-width:720px){
  /* En móvil cada día es una ficha: fecha, cifra de usuarios con su variación y los botones debajo. */
  .opc{display:none}td.dia .not{display:none}.acc{justify-content:flex-start}
  thead{display:none}
  #filas tr{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;align-items:baseline;padding:12px 0;border-bottom:1px solid var(--line)}
  #filas td{border:0;padding:0;text-align:left}
  #filas td.dia,#filas td:last-child{grid-column:1/-1}
  #filas td:last-child{margin-top:8px}
  #filas td:nth-child(2)::after{content:" UU España";font-size:12px;color:var(--muted)}
  #filas tr.det{display:block;padding:0}#filas tr.det td{padding:12px}
  .dir li{grid-template-columns:auto 1fr}.dir .pv{grid-column:2}
}
</style></head><body>
<div class="wrap">
<header>
  <p class="hub"><a href="/">⌂ Herramientas SEO</a></p>
  <h1><small>Mundo Deportivo · SEO</small>Informes diarios de audiencia</h1>
  <p>Cada mañana a las 08:30 se genera solo el informe de ayer y queda guardado aquí. También puedes generar o rehacer cualquier día.</p>
</header>

<section class="panel" aria-labelledby="t-gen">
  <h2 id="t-gen">Generar <span class="sub">una captura tarda unos 10 minutos: Marfeel solo admite una consulta por minuto</span></h2>
  <form class="form" id="f">
    <label class="campo">Día<input type="date" id="fecha" required></label>
    <button class="pri" type="submit" id="go">Generar informe</button>
    <label class="chk"><input type="checkbox" id="forzar"> Volver a capturar si ya existe</label>
  </form>
  <div class="estado" id="estado" aria-live="polite"></div>
  <div class="faltan" id="faltan" hidden></div>
</section>

<section aria-labelledby="t-arch">
  <h2 id="t-arch">Archivo <span class="sub" id="cuenta"></span></h2>
  <div class="tw"><table>
    <thead><tr><th>Día</th><th class="num">UU España</th><th class="num">vs 2025</th><th class="num opc">PV España</th><th class="num opc">vs 2025</th><th></th></tr></thead>
    <tbody id="filas"><tr><td colspan="6" class="vacio">Cargando…</td></tr></tbody>
  </table></div>
</section>

<section class="pie">
  <p><strong>Qué hay en cada informe.</strong> Usuarios únicos y páginas vistas de ayer (España y global), comparación con el mismo día del año anterior, evolutivo del mes, las 10 noticias y los 10 directos más vistos y las tendencias de Google España del momento de la captura.</p>
  <p>«Guardar PDF» abre el informe con el diálogo de impresión del navegador: elige «Guardar como PDF». «Directos» sirve para quitar de la lista piezas que no son un directo aunque su URL lo parezca; el cambio se aplica al momento a todos los informes.</p>
</section>
</div>
<script>
(function(){
  var B=${JSON.stringify(base)};
  var nf=new Intl.NumberFormat("es-ES"),$=function(id){return document.getElementById(id)};
  var esc=function(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")};
  var largo=function(f){return new Date(f+"T12:00:00Z").toLocaleDateString("es-ES",{weekday:"short",day:"numeric",month:"short",year:"numeric",timeZone:"UTC"})};
  var corto=function(f){return new Date(f+"T12:00:00Z").toLocaleDateString("es-ES",{weekday:"short",day:"numeric",month:"short",timeZone:"UTC"})};
  var delta=function(p){if(p==null)return '<span class="d neu">–</span>';return '<span class="d '+(p>0.5?"pos":p<-0.5?"neg":"neu")+'">'+(p>0?"+":"")+p.toLocaleString("es-ES",{maximumFractionDigits:1})+" %</span>"};
  var abiertos={},temporizador,ultimoVisto,ultimoEstado={};

  function api(ruta,cuerpo){return fetch(ruta,cuerpo?{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(cuerpo)}:undefined).then(function(r){return r.json().then(function(j){j._ok=r.ok;return j})})}

  function pintarEstado(e,aviso){
    var h="";
    if(aviso)h+='<div class="linea"><span class="pill err">Aviso</span><span>'+esc(aviso)+"</span></div>";
    if(e.activo){
      var a=e.activo,quedan=Math.max(1,Math.round(((a.total-a.paso)*61+60)/60)),pct=Math.max(4,Math.round(a.paso/a.total*100));
      h+='<div class="linea"><span class="pill run">Capturando</span><strong>'+esc(corto(a.fecha))+"</strong><span>"+esc(a.texto)+" · paso "+a.paso+" de "+a.total+'</span><span class="muted">quedan unos '+quedan+" min</span></div>";
      h+='<div class="barra-p" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+pct+'"><i style="width:'+pct+'%"></i></div>';
    }
    if(e.cola&&e.cola.length)h+='<div class="linea muted">En cola: '+e.cola.map(corto).map(esc).join(" · ")+"</div>";
    if(!e.activo&&e.ultimo){
      var u=e.ultimo;
      h+=u.ok?'<div class="linea"><span class="pill ok">Listo</span><span>Informe del '+esc(corto(u.fecha))+" generado"+(u.segundos?" en "+Math.round(u.segundos/60)+" min":"")+'. <a href="'+B+'/informe/'+u.fecha+'">Abrir</a>'+(u.aviso?' · <span class="muted">'+esc(u.aviso)+"</span>":"")+"</span></div>"
            :'<div class="linea"><span class="pill err">Error</span><span>'+esc(corto(u.fecha))+": "+esc(u.error)+"</span></div>";
    }
    $("estado").innerHTML=h;
  }

  function pintarFaltan(faltan,e){
    var ocupados=(e.cola||[]).concat(e.activo?[e.activo.fecha]:[]);
    var libres=faltan.filter(function(f){return ocupados.indexOf(f)<0});
    var c=$("faltan"),clave=libres.join(",");
    if(c.dataset.clave===clave)return; // sin cambios: no se repinta (no se pierde el foco al refrescar)
    c.dataset.clave=clave;c.hidden=!libres.length;
    c.innerHTML=libres.length?'<span class="muted">Días sin informe en las dos últimas semanas:</span>'+libres.map(function(f){return '<button type="button" data-gen="'+f+'">'+esc(corto(f))+"</button>"}).join("")+(libres.length>1?'<button type="button" data-gen="'+libres.join(",")+'">Generar todos</button>':""):"";
  }

  function pintarArchivo(lista){
    $("cuenta").textContent=lista.length?lista.length+(lista.length===1?" informe guardado":" informes guardados"):"";
    if(!lista.length){$("filas").innerHTML='<tr><td colspan="6" class="vacio">Todavía no hay informes guardados. Genera el primero arriba.</td></tr>';return}
    $("filas").innerHTML=lista.map(function(x){
      var f=x.fecha;
      return '<tr><td class="dia"><a href="'+B+'/informe/'+f+'">'+esc(largo(f))+'</a><div class="not">'+esc(x.noticia||"")+"</div></td>"
        +'<td class="num"><span class="cifra">'+nf.format(x.uu_es)+'</span></td><td class="num">'+delta(x.uu_es_yoy)+"</td>"
        +'<td class="num opc"><span class="cifra">'+nf.format(x.pv_es)+'</span></td><td class="num opc">'+delta(x.pv_es_yoy)+"</td>"
        +'<td><div class="acc"><a class="btn" href="'+B+'/informe/'+f+'">Abrir</a><a class="btn" href="'+B+'/informe/'+f+'?imprimir=1" target="_blank" rel="noopener">PDF</a><a class="btn" href="'+B+'/informe/'+f+'.md" target="_blank" rel="noopener">Markdown</a><button type="button" data-copia="'+B+'/informe/'+f+'.datos.txt">Copiar datos</button><button type="button" data-copia="'+B+'/informe/'+f+'.txt">Copiar correo</button><button type="button" data-dir="'+f+'" aria-expanded="'+(abiertos[f]?"true":"false")+'">Directos</button></div></td></tr>'
        +(abiertos[f]?'<tr class="det"><td colspan="6" id="det-'+f+'">'+abiertos[f]+"</td></tr>":"");
    }).join("");
  }

  function cargar(){
    clearTimeout(temporizador);
    return api(B+"/api/informes").then(function(j){
      var e=ultimoEstado=j.estado||{};
      if(!$("fecha").value){$("fecha").value=j.ayer}
      $("fecha").max=j.ayer;
      pintarEstado(e);pintarFaltan(j.faltan||[],e);
      var marca=JSON.stringify(j.informes.map(function(x){return x.fecha+x.generado}));
      if(marca!==ultimoVisto){ultimoVisto=marca;pintarArchivo(j.informes)}
      window._informes=j.informes;
      temporizador=setTimeout(cargar,(e.activo||(e.cola&&e.cola.length))?5000:60000);
    }).catch(function(){temporizador=setTimeout(cargar,15000)});
  }

  function generar(fechas,forzar){
    var cola=fechas.slice(),aviso="";
    $("go").disabled=true;
    (function sig(){
      if(!cola.length){$("go").disabled=false;return cargar().then(function(){if(aviso)pintarEstado(ultimoEstado,aviso)})}
      return api(B+"/api/generar",{fecha:cola.shift(),forzar:forzar}).then(function(j){if(j.error)aviso=j.error;else if(j.aviso)aviso=j.aviso;return sig()});
    })().catch(function(){$("go").disabled=false;pintarEstado(ultimoEstado,"No se ha podido contactar con el servidor.")});
  }

  function pintarDirectos(f,lista){
    return "<strong>Directos del "+esc(corto(f))+'</strong> <span class="muted">· desmarca los que no sean un directo</span><ul class="dir">'+lista.map(function(d){
      return '<li class="'+(d.excluido?"fuera":"")+'"><input type="checkbox" '+(d.excluido?"":"checked")+' data-id="'+esc(d.id)+'" data-f="'+f+'" aria-label="Es un directo: '+esc(d.titulo)+'"'+(d.id&&!d.auto?"":" disabled")+'><span class="t"><a href="'+esc(d.url)+'" target="_blank" rel="noopener">'+esc(d.titulo)+"</a></span><span class=\\"pv\\">"+nf.format(d.pv)+" PV</span></li>";
    }).join("")+"</ul>";
  }
  function abrirDirectos(f){
    if(abiertos[f]){delete abiertos[f];return pintarArchivo(window._informes)}
    abiertos[f]='<span class="muted">Cargando directos…</span>';pintarArchivo(window._informes);
    api(B+"/api/directos/"+f).then(function(j){abiertos[f]=j.directos?pintarDirectos(f,j.directos):esc(j.error||"Error");pintarArchivo(window._informes)});
  }

  function copiar(b){var u=b.dataset.copia,t0=b.textContent;fetch(u).then(function(r){return r.text()}).then(function(t){return navigator.clipboard.writeText(t)}).then(function(){b.textContent="Copiado";setTimeout(function(){b.textContent=t0},1800)}).catch(function(){window.open(u,"_blank")})}
  $("f").addEventListener("submit",function(ev){ev.preventDefault();generar([$("fecha").value],$("forzar").checked)});
  document.addEventListener("click",function(ev){
    var b=ev.target.closest("button");if(!b)return;
    if(b.dataset.gen)generar(b.dataset.gen.split(",").reverse(),false);
    else if(b.dataset.dir)abrirDirectos(b.dataset.dir);
    else if(b.dataset.copia)copiar(b);
  });
  document.addEventListener("change",function(ev){
    var c=ev.target;if(!c.dataset||!c.dataset.id)return;
    var li=c.closest("li"),f=c.dataset.f;
    api(B+"/api/excluir",{id:c.dataset.id,quitar:c.checked,motivo:"Marcado en la web: "+li.querySelector(".t").textContent.slice(0,120)}).then(function(j){
      if(j.error){c.checked=!c.checked;return}
      li.classList.toggle("fuera",!c.checked);
      api(B+"/api/directos/"+f).then(function(d){if(d.directos&&abiertos[f])abiertos[f]=pintarDirectos(f,d.directos)});
    });
  });
  cargar();
})();
</script>
</body></html>`;
