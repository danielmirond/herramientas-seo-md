// Página de «Hoy interesa»: HTML autocontenido con la misma tipografía y colores que el informe diario. Recibe la ruta
// base del hub (/hoy-interesa); los datos los pide a <base>/api/propuesta y los pinta en el navegador.
const FUENTES = `<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Barlow+Condensed:wght@500;600;700&family=IBM+Plex+Sans:ital,wght@0,400;0,500;0,600;1,400&display=swap">`;

export const pagina = (base = "") => `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow">
<title>Hoy interesa · Mundo Deportivo</title>
${FUENTES}
<style>
:root{--bg:#f6f6f3;--panel:#ffffff;--fg:#17202b;--muted:#5b6673;--line:#dfe3e8;--accent:#1d4f91;--accent-soft:#e7eef9;--pos:#1e7a4a;--neg:#b42318;--warn-bg:#fdf1e3;--warn-fg:#8a4b0c;--ok-bg:#e4f4ea;--ok-fg:#1e6b43;--chip:#eef1f4;--font-d:"Barlow Condensed","Arial Narrow",sans-serif;--font-b:"IBM Plex Sans",system-ui,-apple-system,"Segoe UI",sans-serif}
@media (prefers-color-scheme: dark){:root{--bg:#121619;--panel:#1a2026;--fg:#e8ecef;--muted:#9aa5b1;--line:#2b343d;--accent:#6b96d9;--accent-soft:#1f2c3f;--pos:#5fc48b;--neg:#f0786b;--warn-bg:#3a2a14;--warn-fg:#f1c68a;--ok-bg:#163424;--ok-fg:#9ad8b3;--chip:#262e36;color-scheme:dark}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font-family:var(--font-b);font-size:15px;line-height:1.45;padding:0 max(16px,env(safe-area-inset-right,0px)) 56px max(16px,env(safe-area-inset-left,0px))}
.wrap{max-width:1180px;margin:0 auto;display:grid;gap:26px}.wrap>*{min-width:0}
header{padding-block:28px 14px;border-bottom:3px solid var(--accent)}
header p.hub{margin:0 0 10px;font-size:13px}header p.hub a{color:var(--accent);text-decoration:none;font-weight:600}header p.hub a:hover{text-decoration:underline}
h1{font-family:var(--font-d);font-weight:700;font-size:clamp(30px,5vw,44px);line-height:1;margin:0;text-wrap:balance}
h1 small{display:block;font-size:.42em;font-weight:600;color:var(--accent);letter-spacing:.12em;text-transform:uppercase;margin-bottom:6px}
header p{margin:8px 0 0;color:var(--muted);font-size:13.5px;max-width:80ch}
h2{font-family:var(--font-d);font-weight:600;font-size:26px;margin:0 0 12px;display:flex;flex-wrap:wrap;align-items:baseline;gap:4px 12px}
h2 .sub{font-family:var(--font-b);font-size:13px;font-weight:400;color:var(--muted)}
.panel{background:var(--panel);border:1px solid var(--line);border-radius:6px;padding:16px}
.form{display:flex;flex-wrap:wrap;gap:12px 14px;align-items:flex-end}
label.campo{display:grid;gap:4px;font-size:11.5px;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);font-weight:600}
select{font:inherit;font-size:15px;letter-spacing:0;text-transform:none;font-weight:400;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:5px;padding:8px 10px;min-height:40px}
button,a.btn{font:inherit;color:var(--fg);background:var(--chip);border:1px solid var(--line);border-radius:5px;padding:6px 11px;cursor:pointer;text-decoration:none;white-space:nowrap}
button:hover,a.btn:hover{border-color:var(--accent)}
button.pri{background:var(--accent);border-color:var(--accent);color:#fff;font-weight:600;padding:9px 18px;min-height:40px}
button:disabled{opacity:.55;cursor:default}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(130px,1fr));gap:10px;margin-top:14px}
.kpi{background:var(--bg);border:1px solid var(--line);border-radius:6px;padding:10px 12px}.kpi b{display:block;font-family:var(--font-d);font-size:28px;line-height:1;font-weight:600}.kpi span{font-size:12px;color:var(--muted)}
.estado{margin-top:12px;font-size:13.5px;color:var(--muted)}.estado:empty{display:none}
.pill{display:inline-block;font-size:11.5px;padding:2px 8px;border-radius:3px;font-weight:600;white-space:nowrap}
.pill.ok{background:var(--ok-bg);color:var(--ok-fg)}.pill.prop{background:var(--accent-soft);color:var(--accent)}.pill.sin{background:var(--warn-bg);color:var(--warn-fg)}.pill.cat{background:var(--chip);color:var(--muted);font-weight:500}
.tw{overflow-x:auto}
table{width:100%;border-collapse:collapse;font-size:14px}
th{font-size:11.5px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:600;text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);white-space:nowrap}
td{padding:9px 10px;border-bottom:1px solid var(--line);vertical-align:top}
td.sel{width:1%}td.sel input{width:18px;height:18px;margin:2px 0 0}
.num{text-align:right;font-variant-numeric:tabular-nums;white-space:nowrap}
.eti{font-family:var(--font-d);font-size:20px;font-weight:600;line-height:1.1}
.eti input{font:inherit;font-size:19px;font-weight:600;color:var(--fg);background:transparent;border:0;border-bottom:1px dashed var(--line);padding:0 0 2px;width:100%;min-width:140px}
.eti input:focus{outline:0;border-bottom-color:var(--accent)}
.term{font-size:12.5px;color:var(--muted);margin-top:3px}
.pieza a{color:var(--fg);text-decoration:none;font-weight:500}.pieza a:hover{color:var(--accent);text-decoration:underline}
.pieza .meta{font-size:12px;color:var(--muted);margin-top:2px}
.pieza select{font-size:13px;min-height:0;padding:3px 6px;margin-top:4px;max-width:420px}
tr.fuera td{opacity:.55}
.lista{list-style:none;margin:0;padding:0;display:grid;gap:6px}
.lista li{display:grid;grid-template-columns:auto 1fr auto;gap:10px;align-items:baseline;font-size:14px}
.lista a{color:inherit;text-decoration:none}.lista a:hover{text-decoration:underline}
.lista .n{font-family:var(--font-d);font-weight:600;color:var(--muted);width:2ch;text-align:right}
.muted{color:var(--muted)}
.salida{margin-top:12px}.salida textarea{width:100%;min-height:150px;font:13px/1.5 ui-monospace,Menlo,monospace;color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:5px;padding:10px}
.pie{font-size:13px;color:var(--muted);border-top:1px solid var(--line);padding-top:12px}.pie p{margin:4px 0;max-width:90ch}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
@media (max-width:860px){th.opc,td.opc{display:none}}
</style></head><body>
<div class="wrap">
<header>
  <p class="hub"><a href="/">⌂ Herramientas SEO</a></p>
  <h1><small>Mundo Deportivo · SEO</small>Hoy interesa</h1>
  <p>Qué está buscando la gente ahora mismo en España (Google Trends y X) y qué pieza de MD enlazar para cada tendencia. Marca las entradas que quieras, ajusta la etiqueta y copia la lista para el módulo de la cabecera.</p>
</header>

<section class="panel" aria-labelledby="t-gen">
  <h2 id="t-gen">Propuesta <span class="sub" id="cuando"></span></h2>
  <form class="form" id="f">
    <label class="campo">Ventana de tendencias<select id="horas"><option value="4">Últimas 4 h</option><option value="12" selected>Últimas 12 h</option><option value="24">Últimas 24 h</option><option value="48">Últimas 48 h</option></select></label>
    <label class="campo">Mostrar<select id="filtro"><option value="todas">Todas</option><option value="pieza" selected>Con pieza en MD</option><option value="nuevas">Solo propuestas nuevas</option><option value="sin">Sin pieza (huecos)</option><option value="deporte">Solo deportivas</option></select></label>
    <button class="pri" type="submit" id="go">Actualizar</button>
    <button type="button" id="copiar" disabled>Copiar selección</button>
    <span class="muted" id="nsel"></span>
  </form>
  <div class="kpis" id="kpis"></div>
  <div class="estado" id="estado" aria-live="polite"></div>
  <div class="salida" id="salida" hidden><textarea id="texto" readonly aria-label="Lista para el módulo"></textarea></div>
</section>

<section aria-labelledby="t-g">
  <h2 id="t-g">Tendencias de Google España <span class="sub" id="sub-g"></span></h2>
  <div class="tw"><table>
    <thead><tr><th></th><th>Etiqueta · término</th><th class="num">Búsquedas</th><th class="opc">Categoría</th><th>Pieza de MD a enlazar</th><th>Estado</th></tr></thead>
    <tbody id="filas-g"><tr><td colspan="6" class="muted">Cargando…</td></tr></tbody>
  </table></div>
</section>

<section aria-labelledby="t-x">
  <h2 id="t-x">Tendencias de X <span class="sub" id="sub-x"></span></h2>
  <div class="tw"><table>
    <thead><tr><th></th><th>Etiqueta · término</th><th class="num">Tuits</th><th class="opc">Horas arriba</th><th>Pieza de MD a enlazar</th><th>Estado</th></tr></thead>
    <tbody id="filas-x"><tr><td colspan="6" class="muted">Cargando…</td></tr></tbody>
  </table></div>
</section>

<section class="panel" aria-labelledby="t-cab">
  <h2 id="t-cab">Ahora en el módulo <span class="sub">lo que enlaza la cabecera de MD en este momento</span></h2>
  <ul class="lista" id="cabecera"></ul>
</section>

<section class="pie">
  <p><strong>Cómo se cruza.</strong> Una tendencia casa con una pieza cuando todas las palabras del término (o de una búsqueda relacionada de Google) aparecen en el slug, el titular o las keywords de una pieza publicada en las últimas 48 h en el sitemap de noticias de MD. Gana la más reciente; las de horarios suman un poco. «Ya en el módulo» quiere decir que la cabecera ya lleva una entrada con esa tendencia.</p>
  <p>La etiqueta es editable: escribe la que vaya a salir en la cabecera (dos o tres palabras, como se busca). Si la pieza elegida no es la mejor, cambia a una alternativa en el desplegable. Los datos se vuelven a pedir a Google como mucho cada 10 minutos.</p>
</section>
</div>
<script>
(function(){
  var B=${JSON.stringify(base)};
  var $=function(id){return document.getElementById(id)},nf=new Intl.NumberFormat("es-ES");
  var esc=function(s){return String(s==null?"":s).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;")};
  var datos=null,elegidas={},etiquetas={},piezaDe={};
  var hora=function(iso){return new Date(iso).toLocaleTimeString("es-ES",{hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"})};
  var dia=function(iso){return new Date(iso).toLocaleString("es-ES",{weekday:"short",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit",timeZone:"Europe/Madrid"})};

  function estadoDe(t){
    if(t.en_cabecera)return '<span class="pill ok" title="'+esc(t.en_cabecera.url)+'">Ya en el módulo · '+esc(t.en_cabecera.texto)+'</span>';
    if(t.pieza)return '<span class="pill prop">Propuesta</span>';
    return '<span class="pill sin">Sin pieza</span>';
  }
  function piezaHtml(t,clave){
    if(!t.pieza)return '<span class="muted">No hay pieza reciente en MD'+(t.relacionadas&&t.relacionadas.length?' · relacionadas: '+esc(t.relacionadas.join(", ")):"")+'</span>';
    var ops=[t.pieza].concat(t.alternativas||[]);
    var h='<div class="pieza"><a href="'+esc(t.pieza.url)+'" target="_blank" rel="noopener">'+esc(t.pieza.titulo||t.pieza.url)+'</a><div class="meta">'+esc(dia(t.pieza.fecha))+(t.via&&t.via!=="termino"?' · casa por '+esc(t.via.replace("relacionada: ","«")+"»"):"")+'</div>';
    if(ops.length>1)h+='<select data-pieza="'+clave+'" aria-label="Pieza a enlazar">'+ops.map(function(p,i){return '<option value="'+i+'">'+esc((p.titulo||p.url).slice(0,80))+' · '+esc(hora(p.fecha))+'</option>'}).join("")+'</select>';
    return h+'</div>';
  }
  function fila(t,clave,volumen,extra){
    var sel=!!elegidas[clave];
    return '<tr class="'+(t.en_cabecera?"fuera":"")+'"><td class="sel"><input type="checkbox" data-sel="'+clave+'" '+(sel?"checked":"")+(t.pieza?"":" disabled")+' aria-label="Incluir '+esc(t.etiqueta)+'"></td>'
      +'<td><div class="eti"><input data-eti="'+clave+'" value="'+esc(etiquetas[clave]||t.etiqueta)+'" aria-label="Etiqueta"></div><div class="term">'+esc(t.termino)+(t.hace_h!=null?' · desde hace '+t.hace_h+' h':"")+(t.crecimiento?' · +'+nf.format(t.crecimiento)+' %':"")+'</div></td>'
      +'<td class="num">'+volumen+'</td><td class="opc">'+extra+'</td><td>'+piezaHtml(t,clave)+'</td><td>'+estadoDe(t)+'</td></tr>';
  }
  function pasa(t){
    var f=$("filtro").value;
    if(f==="pieza")return !!t.pieza;if(f==="nuevas")return !!t.pieza&&!t.en_cabecera;if(f==="sin")return !t.pieza;if(f==="deporte")return t.categoria==="deportiva";return true;
  }
  function pintar(){
    var d=datos;
    $("cuando").textContent="generada a las "+hora(d.generado)+" · "+d.piezas+" piezas de MD de las últimas "+d.piezas_horas+" h";
    var r=d.resumen;
    $("kpis").innerHTML=[["Tendencias",r.tendencias],["Con pieza en MD",r.con_pieza],["Ya en el módulo",r.ya_en_cabecera],["Propuestas nuevas",r.propuestas],["Sin pieza",r.sin_pieza]].map(function(k){return '<div class="kpi"><b>'+k[1]+'</b><span>'+k[0]+'</span></div>'}).join("");
    $("estado").innerHTML=d.avisos.length?d.avisos.map(function(a){return '<span class="pill sin">Aviso</span> '+esc(a)}).join("<br>"):"";
    $("sub-g").textContent="últimas "+d.horas+" h · por volumen de búsquedas";
    var fg=d.google.map(function(t,i){return pasa(t)?fila(t,"g"+i,esc(t.trafico||"–"),(t.categorias||[]).map(function(c){return '<span class="pill cat">'+esc(c)+'</span>'}).join(" ")):""}).join("");
    $("filas-g").innerHTML=d.google.length?(fg||'<tr><td colspan="6" class="muted">Ninguna tendencia pasa el filtro.</td></tr>'):'<tr><td colspan="6" class="muted">Google Trends no ha respondido.</td></tr>';
    $("sub-x").textContent=d.x.length?"fuente "+(d.fuente_x||"")+" · por tiempo arriba":"";
    var fx=d.x.map(function(t,i){return (pasa(t)||$("filtro").value==="deporte")?fila(t,"x"+i,t.tuits?nf.format(t.tuits):"–",t.horas_arriba!=null?t.horas_arriba+" h":""):""}).join("");
    $("filas-x").innerHTML=d.x.length?(fx||'<tr><td colspan="6" class="muted">Ninguna tendencia pasa el filtro.</td></tr>'):'<tr><td colspan="6" class="muted">Sin tendencias de X (las fuentes públicas no han respondido).</td></tr>';
    $("cabecera").innerHTML=d.cabecera.length?d.cabecera.map(function(c,i){return '<li><span class="n">'+(i+1)+'</span><a href="'+esc(c.url)+'" target="_blank" rel="noopener">'+esc(c.texto)+'</a><span class="muted">'+(c.en_tendencias?'es tendencia ahora':'no es tendencia ahora')+'</span></li>'}).join(""):'<li class="muted">No se ha podido leer la cabecera de MD.</li>';
    seleccion();
  }
  function tendencia(clave){return clave[0]==="g"?datos.google[+clave.slice(1)]:datos.x[+clave.slice(1)]}
  function seleccion(){
    var claves=Object.keys(elegidas).filter(function(k){return elegidas[k]});
    $("nsel").textContent=claves.length?claves.length+" seleccionadas":"";
    $("copiar").disabled=!claves.length;
    if(!claves.length){$("salida").hidden=true;return}
    $("texto").value=claves.map(function(k){var t=tendencia(k),ops=[t.pieza].concat(t.alternativas||[]),p=ops[piezaDe[k]||0]||t.pieza;return (etiquetas[k]||t.etiqueta)+" → "+p.url}).join("\\n");
    $("salida").hidden=false;
  }
  function cargar(refrescar){
    clearTimeout(cargar.t);$("go").disabled=true;
    fetch(B+"/api/propuesta?horas="+$("horas").value+(refrescar?"&refrescar=1":"")).then(function(r){return r.json()}).then(function(j){
      if(j.error)throw new Error(j.error);
      datos=j;elegidas={};etiquetas={};piezaDe={};pintar();
    }).catch(function(e){$("estado").innerHTML='<span class="pill sin">Error</span> '+esc(e.message)}).finally(function(){$("go").disabled=false;cargar.t=setTimeout(function(){cargar(false)},10*60*1000)});
  }
  $("f").addEventListener("submit",function(ev){ev.preventDefault();cargar(true)});
  $("horas").addEventListener("change",function(){cargar(false)});
  $("filtro").addEventListener("change",function(){if(datos)pintar()});
  document.addEventListener("change",function(ev){
    var el=ev.target;
    if(el.dataset.sel){elegidas[el.dataset.sel]=el.checked;seleccion()}
    else if(el.dataset.pieza){piezaDe[el.dataset.pieza]=+el.value;seleccion()}
  });
  document.addEventListener("input",function(ev){var el=ev.target;if(el.dataset.eti){etiquetas[el.dataset.eti]=el.value;seleccion()}});
  $("copiar").addEventListener("click",function(){var b=$("copiar"),t0=b.textContent;navigator.clipboard.writeText($("texto").value).then(function(){b.textContent="Copiado";setTimeout(function(){b.textContent=t0},1800)}).catch(function(){$("texto").select()})});
  cargar(false);
})();
</script>
</body></html>`;
