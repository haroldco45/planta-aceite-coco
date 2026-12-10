// Robot de Planta de Aceite de Coco (Vibras Positivas HM)
// Cada 30 minutos: noticias de Colombia (coco, aceite y Bajo Cauca con sus vecinos) y una casilla aparte con el negocio en el mundo (Google News).
// Cada 7 días (o la primera vez): fotos reales de Wikimedia Commons (proceso, prensas, copra, aceite) con su crédito.
import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
import { execSync } from "node:child_process";

// grupo: "region" = Bajo Cauca y vecinos · "colombia" = coco y aceite en Colombia · "mundo" = el negocio en el mundo
const BUSQUEDAS = [
  // Coco y aceite de coco en Colombia (lo principal)
  { q: "coco Colombia productores OR cultivo OR cosecha OR precio", idioma: "es", grupo: "colombia" },
  { q: "\"aceite de coco\" Colombia", idioma: "es", grupo: "colombia" },
  { q: "coco Córdoba OR Urabá OR Sucre OR Morrosquillo OR Moñitos", idioma: "es", grupo: "colombia" },
  { q: "coco Tumaco OR Nariño OR Cauca OR Chocó OR \"San Andrés\" OR Guapi", idioma: "es", grupo: "colombia" },
  { q: "cocoteros OR \"palma de coco\" OR Fedecoco OR \"cadena del coco\" Colombia", idioma: "es", grupo: "colombia" },
  { q: "\"agua de coco\" OR \"coco deshidratado\" OR \"harina de coco\" Colombia", idioma: "es", grupo: "colombia" },
  { q: "agroindustria Colombia planta transformación campesinos asociación", idioma: "es", grupo: "colombia" },
  { q: "\"Puerto Libertador\" coco OR Asoagro OR \"aceite de coco\"", idioma: "es", grupo: "colombia" },
  { q: "Aceluz OR \"San Bernardo del Viento\" coco aceite", idioma: "es", grupo: "colombia" },
  { q: "\"Puerto Libertador\" OR \"San José de Uré\" OR Montelíbano productores asociación", idioma: "es", grupo: "region" },
  // Regional: Bajo Cauca antioqueño y vecinos
  { q: "\"Bajo Cauca\" agro OR campesinos OR cultivos OR \"proyectos productivos\"", idioma: "es", grupo: "region" },
  { q: "Caucasia Antioquia emprendimiento OR agroindustria OR empresa OR planta", idioma: "es", grupo: "region" },
  { q: "\"Bajo Cauca\" reconversión OR sustitución OR minería alternativas", idioma: "es", grupo: "region" },
  { q: "El Bagre OR Cáceres OR Tarazá OR Zaragoza OR Nechí Antioquia productores", idioma: "es", grupo: "region" },
  { q: "\"Bajo Cauca\" Antioquia", idioma: "es", grupo: "region" },
  { q: "Caucasia Antioquia", idioma: "es", grupo: "region" },
  { q: "Córdoba campesinos productores agroindustria Montería OR Sahagún OR Montelíbano", idioma: "es", grupo: "region" },
  { q: "Urabá OR Sucre productores agro proyecto productivo", idioma: "es", grupo: "region" },
  // El negocio en el mundo (casilla aparte)
  { q: "\"coconut oil\" prices market", idioma: "en", grupo: "mundo" },
  { q: "\"virgin coconut oil\" production OR export", idioma: "en", grupo: "mundo" },
  { q: "\"precio del coco\" OR \"aceite de coco\" mercado mundial", idioma: "es", grupo: "mundo" }
];

// tema = la sección de la app donde se usa la foto
const FOTOS = [
  { q: "virgin coconut oil", tema: "aceite" },
  { q: "coconut oil making", tema: "aceite" },
  { q: "coconut oil production", tema: "planta" },
  { q: "coconut processing factory", tema: "planta" },
  { q: "oil expeller machine", tema: "prensa" },
  { q: "copra drying", tema: "copra" },
  { q: "copra", tema: "copra" },
  { q: "grated coconut", tema: "rallado" },
  { q: "coconut dehusking", tema: "descascarado" },
  { q: "coconut husk", tema: "descascarado" },
  { q: "coconut harvest", tema: "campo" },
  { q: "coconut plantation", tema: "campo" },
  { q: "coconut shell charcoal", tema: "subproductos" },
  { q: "coir fibre", tema: "subproductos" }
];

const hora = () => new Date().toLocaleString("sv-SE", { timeZone: "America/Bogota" }).replace(" ", "T") + "-05:00";
const limpiar = s => (s || "").replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, "")
  .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&nbsp;/g, " ").trim();
const tag = (xml, t) => { const m = xml.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`)); return m ? limpiar(m[1]) : ""; };
const UA = { "User-Agent": "PlantaAceiteCocoBot/1.0 (Vibras Positivas HM; github.com/haroldco45/planta-aceite-coco)" };

async function noticias({ q, idioma, grupo = "colombia" }) {
  const en = idioma === "en";
  const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q + (grupo === "mundo" ? " when:30d" : " when:90d"))}&hl=${en ? "en-US" : "es-419"}&gl=${en ? "US" : "CO"}&ceid=${en ? "US:en" : "CO:es-419"}`;
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(q + " " + r.status);
  const xml = await r.text();
  return [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].slice(0, 12).map(([, it]) => {
    const fuente = tag(it, "source");
    let titulo = tag(it, "title");
    if (fuente && titulo.endsWith(" - " + fuente)) titulo = titulo.slice(0, -(fuente.length + 3));
    return { titulo, enlace: tag(it, "link"), fuente, fecha: new Date(tag(it, "pubDate")).toISOString(), tema: q, idioma, grupo };
  });
}

async function buscarFotos(q) {
  const api = "https://commons.wikimedia.org/w/api.php?" + new URLSearchParams({
    action: "query", format: "json", generator: "search", gsrsearch: q + " filetype:bitmap",
    gsrnamespace: "6", gsrlimit: "15", prop: "imageinfo", iiprop: "url|size|extmetadata|mime", iiurlwidth: "1600"
  });
  const r = await fetch(api, { headers: UA });
  if (!r.ok) throw new Error("commons " + r.status);
  const j = await r.json();
  return Object.values(j.query?.pages || {}).map(p => {
    const ii = p.imageinfo?.[0] || {}; const m = ii.extmetadata || {};
    return {
      titulo: p.title, thumb: ii.thumburl, pagina: ii.descriptionurl, ancho: ii.width, alto: ii.height, mime: ii.mime,
      autor: limpiar(m.Artist?.value || "").slice(0, 80) || "Wikimedia Commons",
      licencia: limpiar(m.LicenseShortName?.value || ""), descripcion: limpiar(m.ImageDescription?.value || "").slice(0, 160)
    };
  }).filter(f => f.thumb && /jpe?g/i.test(f.mime || "") && f.ancho >= 900 && f.ancho > f.alto * 1.05
    && /(CC|Public domain|PD)/i.test(f.licencia)
    && /coconut|cocos|coco\b|copra|coprah|expeller|oil press|coir|kelapa|cocotero/i.test(f.titulo)
    && !/map|logo|diagram|drawing|stamp|crab|cake|curry|recipe|chart|label|advert|symbol|jar|doughnut|soap|button|brand|bottle of/i.test(f.titulo));
}

async function bajar(url, destino) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error("foto " + r.status);
  writeFileSync(destino, Buffer.from(await r.arrayBuffer()));
}

// ---------- Noticias ----------
const previo = existsSync("data/hoy.json") ? JSON.parse(readFileSync("data/hoy.json", "utf8")) : {};
const salida = { actualizado: hora(), noticias: previo.noticias || [], mundo: previo.mundo || [] };
const todas = [];
for (const b of BUSQUEDAS) {
  try { todas.push(...await noticias(b)); } catch (e) { console.error("Noticias:", e.message); }
}
const COCO = /\bcocos?\b|cocoteros?|coconuts?|copra|aceite de coco|agua de coco|láuric/i;
const BASURA = /chanel|tipo de cambio|exchange rate|crypto|token|gauff|coco jones|coco bandicoot|cóctel|cocktail|receta|recipe|cocaína|coca\b|cocodrilo/i;
const VIOLENCIA = /asesin|homicid|masacre|muert|disparo|ataque|captur|combat|enfrentamient|sicari|explosiv|secuestr|amenaz|extorsi|desplaz|confinami|herid|cadáver|crimen|clan del golfo|elecci|candidat|fútbol|partido|clima en|pronóstico|motocicleta|robo|hurto|recuperan|policial|draga|corraleja|bomberos|accidente/i;
const DEPORTE = /fútbol|futbol|\bcf\b|\bud\b|\bliga\b|\bgol\b|goles|rival|partido|jornada|entrenador|selección|\bcopa\b|oviedo|segunda parte|primera parte|campeonato|torneo|concierto|cantante|reguetón|película|serie\b/i;
const MEDIOS_ESPANA = /el día de córdoba|diario córdoba|cordópolis|tinta amarilla|interempresas|\babc\b|el país|20minutos|la vanguardia|el mundo\b|\bmarca\b|\bas\b|europa press|el confidencial|okdiario|la razón \(es\)|el español|heraldo de aragón|la voz de|diario de sevilla|huelva|málaga|cadena ser|cope\b|onda cero/i;
const ECONOMIA = /econom|pobreza|minería|minero|ordenamiento|\bpot\b|vía|vial|obras por impuestos|inversi|regalías|comercio|comerciantes|negocio|formaliz|ingresos|desarrollo|sena\b|capacitaci|innovaci|seguridad alimentaria/i;
const SUCESOS = /cuatrillizos|fuga|presos|detenid|cárcel|juegos departamentales|indeportes|rayo|descarga eléctrica|incendio|inundaci|emergencia|tragedia|clima|lluvias|aguacero/i;
const EXTRANJERO = /venezuel|paria|ecuador|perú|brasil|méxico|india|filipinas|indonesia|sri lanka|vietnam|tailandia|españa|china/i;
const BAJO_CAUCA = /bajo cauca|caucasia|el bagre|cáceres|tarazá|zaragoza|nechí/i;
const VECINOS = /córdoba|montería|puerto libertador|san josé de uré|ayapel|san bernardo del viento|sahagún|montelíbano|planeta rica|lorica|moñitos|urabá|apartadó|turbo|necoclí|arboletes|sucre|sincelejo|tolú|coveñas|morrosquillo/i;
const AGRO = /agro|campo|campesin|cultiv|siembr|cosech|productiv|productor|emprend|empresa|empleo|planta|industria|reconversi|sustituci|asociaci|cooperativ|cacao|arroz|maíz|ñame|plátano|yuca|ganad|pesca|feria|mercado|exporta/i;
const COLOMBIA = /colombia|colombian|antioquia|urabá|\bsucre\b|bolívar|cartagena|barranquilla|santa marta|magdalena|guajira|nariño|tumaco|\bcauca\b|chocó|valle del cauca|buenaventura|pacífico colombiano|san andrés|providencia|guapi|\bcesar\b|atlántico|montería|sincelejo|medellín|bogotá|fedecoco|asoagro|aceluz|invima|sena\b|ica\b|agrosavia|minagricultura/i;
const MEDIOS_CO = /el tiempo|el colombiano|el heraldo|el universal|el meridiano|la razón|semana|portafolio|la república|el espectador|caracol|rcn|blu radio|agronegocios|contexto ganadero|teleantioquia|telecaribe|diario del sur|el pilón|hoy diario del magdalena|chicanoticias|la chiva|valora analitik|infobae.*colombia|minuto30|q'hubo|vanguardia|el nuevo siglo|pulzo|canal 1|teleamiga|noticias rcn|noticias caracol|cm&|la opinión|el informador|zona cero|proclama|90 minutos|alerta|larazon\.co/i;

function clasificar(n) {
  const t = n.titulo, tf = n.titulo + " " + n.fuente;
  if (!t || BASURA.test(t) || DEPORTE.test(t) || MEDIOS_ESPANA.test(n.fuente)) return null;
  if (BAJO_CAUCA.test(tf) && (AGRO.test(t) || ECONOMIA.test(t)) && !VIOLENCIA.test(t) && !SUCESOS.test(t)) return "region";
  if (VECINOS.test(t) && AGRO.test(t) && !VIOLENCIA.test(t) && !SUCESOS.test(t) && !EXTRANJERO.test(t)) return "region";
  if (COCO.test(t) || (n.grupo === "colombia" && AGRO.test(t))) {
    const esCo = !EXTRANJERO.test(t) && (COLOMBIA.test(t) || (n.idioma === "es" && MEDIOS_CO.test(n.fuente)));
    if (esCo && (COCO.test(t) || /coco|aceite|agroindustri|transformaci/i.test(t)) && !VIOLENCIA.test(t)) return "colombia";
    if (COCO.test(t) && !esCo) return "mundo";
  }
  return null;
}
if (todas.length) {
  const vistos = new Set();
  const limpias = todas.map(n => ({ ...n, grupo: clasificar(n) }))
    .filter(n => n.grupo && !vistos.has(n.titulo.toLowerCase()) && vistos.add(n.titulo.toLowerCase()))
    .sort((a, b) => b.fecha.localeCompare(a.fecha));
  salida.noticias = limpias.filter(n => n.grupo !== "mundo").slice(0, 40);
  salida.mundo = limpias.filter(n => n.grupo === "mundo").slice(0, 10);
}
writeFileSync("data/hoy.json", JSON.stringify(salida, null, 2));
console.log(`Noticias listas ${salida.actualizado}: ${salida.noticias.length}`);

// ---------- Fotos reales (semanal, o la primera vez si hay fotos semilla) ----------
const fotosPrev = existsSync("data/fotos.json") ? JSON.parse(readFileSync("data/fotos.json", "utf8")) : null;
// Fotos revisadas a mano (curadas): el robot no las cambia salvo que se pida con FORZAR_FOTOS=1
const viejas = (fotosPrev && fotosPrev.curadas && process.env.FORZAR_FOTOS !== "1") ? false : !fotosPrev || fotosPrev.semilla || fotosPrev.v !== 4
  || (Date.now() - new Date(fotosPrev.fecha).getTime()) > 7 * 864e5 || process.env.FORZAR_FOTOS === "1";
if (viejas) {
  mkdirSync("img/fotos", { recursive: true });
  const elegidas = []; const usados = new Set();
  const tmp = "img/fotos/_nuevas"; mkdirSync(tmp, { recursive: true });
  for (const { q, tema } of FOTOS) {
    try {
      const lista = await buscarFotos(q);
      let tomadas = 0;
      for (const f of lista) {
        if (tomadas >= 2 || elegidas.length >= 20 || usados.has(f.titulo)) continue;
        usados.add(f.titulo);
        const n = elegidas.length + 1;
        try { await bajar(f.thumb, `${tmp}/planta-${n}.jpg`); elegidas.push({ ...f, archivo: `img/fotos/planta-${n}.jpg`, tema }); tomadas++; }
        catch (e) { console.error(e.message); }
      }
    } catch (e) { console.error("Fotos:", q, e.message); }
  }
  if (elegidas.length >= 6) {
    execSync(`rm -f img/fotos/planta-*.jpg && mv ${tmp}/planta-*.jpg img/fotos/`, { shell: "/bin/bash" });
    try { execSync("command -v convert || (sudo apt-get update -qq && sudo apt-get install -y -qq imagemagick)", { shell: "/bin/bash", stdio: "inherit" }); } catch (e) { console.error("apt:", e.message); }
    const portada = elegidas.find(f => f.tema === "aceite") || elegidas.find(f => f.tema === "planta") || elegidas[0];
    try {
      execSync(`convert "${portada.archivo}" -resize 1200x630^ -gravity center -extent 1200x630 -quality 82 img/fotos/og-planta.jpg`);
      execSync(`for f in img/fotos/planta-*.jpg; do mogrify -resize 1600x1600\\> -quality 80 "$f"; done`, { shell: "/bin/bash" });
    } catch (e) { console.error("ImageMagick:", e.message); }
    writeFileSync("data/fotos.json", JSON.stringify({ v: 4, fecha: new Date().toISOString(), fotos: elegidas }, null, 2));
    console.log("Fotos nuevas:", elegidas.length);
  } else {
    console.log("Pocas fotos nuevas, se dejan las actuales:", elegidas.length);
  }
  execSync(`rm -rf ${tmp}`, { shell: "/bin/bash" });
}
