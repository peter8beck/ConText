const countries = {RU:"Россия",US:"США",GB:"Великобритания",CA:"Канада",AU:"Австралия",DE:"Германия",FR:"Франция",IT:"Италия",ES:"Испания",BR:"Бразилия",IN:"Индия",JP:"Япония",KR:"Южная Корея",TR:"Турция",KZ:"Казахстан",UA:"Украина"};
const cache = new Map();
const entities = {amp:"&",lt:"<",gt:">",quot:'"',apos:"'",nbsp:" "};
function decode(s) { return s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1").replace(/&(#x[\da-f]+|#\d+|[a-z]+);/gi, (m,k)=>{if(k.startsWith("#")){const n=k[1].toLowerCase()==="x"?parseInt(k.slice(2),16):Number(k.slice(1));return n>0&&n<=0x10FFFF?String.fromCodePoint(n):m;}return entities[k]??m;}).trim(); }
function field(xml, tag){return decode((xml.match(new RegExp("<"+tag+"(?:\\s[^>]*)?>([\\s\\S]*?)<\\/"+tag+">","i"))||[])[1]||"");}
function parseRSS(xml){let result=[];for(const m of xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)){const title=field(m[1],"title");if(title&&!result.some(x=>x.title===title))result.push({title,traffic:field(m[1],"ht:approx_traffic"),published:field(m[1],"pubDate")});}return result;}
const json=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
export default {async fetch(request){
 const url=new URL(request.url); if(url.pathname==="/api/trends"){
 const geo=(url.searchParams.get("geo")||"RU").toUpperCase();if(!countries[geo])return json({error:"Неизвестный регион"},400);
 const current=cache.get(geo);if(current&&Date.now()-current.time<180000&&url.searchParams.get("refresh")!=="1")return json({items:current.items,updated:current.time,geo,stale:false});
 try{const res=await fetch("https://trends.google.com/trending/rss?geo="+geo,{headers:{"Accept":"application/rss+xml, application/xml, text/xml, */*","User-Agent":"TrendTextLab/1.0"},signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw new Error("HTTP "+res.status);
 const items=parseRSS(await res.text());if(!items.length)throw new Error("Лента не содержит запросов");
 const entry={items,time:Date.now()};cache.set(geo,entry);return json({items,updated:entry.time,geo,stale:false});
 }catch(e){if(current)return json({items:current.items,updated:current.time,geo,stale:true,error:String(e.message)});return json({error:"Не удалось получить RSS Google Trends: "+String(e.message),geo},502);}
 }
 if(url.pathname!=="/")return new Response("Not found",{status:404});
 return new Response(HTML,{headers:{"Content-Type":"text/html; charset=utf-8","Cache-Control":"no-store"}});
}};
const HTML=String.raw`<!doctype html><html lang="ru"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Trend Text Lab</title>
<style>
:root{color-scheme:dark;--bg:#101110;--line:#323532;--text:#f1f0eb;font-family:Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text)}
main{width:100%;height:100vh;height:100dvh;min-height:0;padding:clamp(8px,1.25vw,16px);display:flex;flex-direction:column;gap:12px;overflow:hidden}
.canvas{position:relative;flex:1 1 0;min-height:0;min-width:0;width:100%;display:flex;flex-direction:column;justify-content:flex-start;padding:0;overflow:hidden}
.phrase{display:flex;flex:0 0 auto;min-width:0;width:100%;flex-wrap:wrap;align-items:center;align-content:center;gap:.16em .12em;font-size:48px;font-weight:650;line-height:1.23;letter-spacing:-.065em;overflow-wrap:anywhere}
.token{display:inline-block;max-width:100%;min-width:0;padding:.025em .12em .07em;border-radius:.06em;color:#101410;white-space:normal;overflow-wrap:anywhere;cursor:default}.token:focus-visible{outline:2px solid white;outline-offset:3px}
.control{font:inherit;line-height:inherit;letter-spacing:inherit;width:1.325em;height:1.325em;flex:0 0 auto;padding:0;border:0;background:#ff8b38;color:#101410;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.control::before{content:"";display:block;width:.5em;height:.58em;background:currentColor;clip-path:polygon(0 0,100% 50%,0 100%);transform:translateX(.035em)}.control.reverse::before{transform:translateX(-.035em) rotate(180deg)}.control:hover:not(:disabled){background:#ffa25f}.control:disabled{cursor:default}.reserve{visibility:hidden;pointer-events:none}
.control:not(:disabled):not(.reserve){animation:reverse-pulse 1.25s ease-in-out infinite}
@keyframes reverse-pulse{0%,100%{opacity:1}50%{opacity:.42}}
@media(prefers-reduced-motion:reduce){.control:not(:disabled):not(.reserve){animation:none}}
.meta{flex:0 0 auto;margin-top:10px;color:#797c78;font-size:12px;line-height:1.5;font-weight:400;letter-spacing:0;overflow-wrap:anywhere}
.err{color:#ffb5a9;font-size:14px;line-height:1.4;flex:0 0 auto}.hidden{display:none!important}.sr-only{position:absolute;width:1px;height:1px;padding:0;margin:-1px;overflow:hidden;clip:rect(0,0,0,0);white-space:nowrap;border:0}
@media(max-width:560px){main{padding:8px;gap:8px}}
</style></head><body><main>
<div id="error" class="err hidden" role="alert"></div><div id="status" class="sr-only" aria-live="polite"></div>
<section class="canvas" id="canvas" aria-label="Холст с цветовой токенизацией"><div class="phrase" id="phrase"><button id="add" class="token control" type="button" aria-label="Заполнить трендами"></button></div><div id="meta" class="meta hidden">Google Trends · <time id="created"></time></div></section>
</main>
<script>
const $=id=>document.getElementById(id);
const categories={noun:["Существительное","#88b7ea"],verb:["Глагол","#f3a589"],adjective:["Прилагательное","#a9d49a"],adverb:["Наречие","#cab0e9"],service:["Служебное слово","#f0d280"],name:["Имя / название","#84c8be"],number:["Число","#e5a9cd"],punct:["Пунктуация","#7e8985"],unknown:["Не определено","#deded4"]};
const dictionaries={
 service:"в на за из к по под от над до у о об для при про с со и или а но да не ни ли же бы что как если то это the a an and or but of in on at for to with by from as is are was were be been this that it he she we they",
 noun:"погода новости прогноз курс доллар рубль евро матч футбол хоккей игра чемпионат сериал фильм кино музыка концерт концертный снег дождь зима лето весна осень день год месяц неделя сегодня результаты расписание билеты цена магазин карта карты город аэропорт поезд спорт выборы финал команда праздник новый год weather news forecast match football hockey basketball game games film movie films tv show music concert snow rain winter summer day year month schedule results tickets price city airport team holiday finals final election elections stock stocks market markets league",
 verb:"купить продать смотреть скачать узнать найти получить играет играть купить победил выиграл проиграл будет идут идет go goes play plays played win wins won lose lost download watch buy sell get find lives",
 adjective:"новый новая новое новые старый старая большой большая русский российский зимний зимняя американский бесплатный бесплатная бесплатное главный главная последние новый new old latest live free big small national international russian american",
 adverb:"сейчас вчера завтра сегодня онлайн быстро бесплатно directly now today yesterday tomorrow online quickly live"
};
// Small locale-specific vocabularies; unknown words are deliberately left unclassified.
const localeByGeo={RU:"ru",US:"en",GB:"en",CA:"en",AU:"en",DE:"de",FR:"fr",IT:"it",ES:"es",BR:"pt",IN:"hi",JP:"ja",KR:"ko",TR:"tr",KZ:"kk",UA:"uk"};
const extraDictionaries={
 de:{service:"der die das den dem des ein eine einer einem einen und oder aber mit ohne von zu für auf in im am an aus bei über unter als dass nicht ist sind war werden",noun:"wetter nachrichten prognose spiel spiele fußball meisterschaft liga mannschaft ergebnis ergebnisse film serie kino musik konzert schnee regen winter sommer tag jahr monat woche preis tickets stadt flughafen zug sport wahlen finale feiertag aktien markt kurs börse euro dollar",verb:"kaufen verkaufen sehen schauen spielen gewinnen verlieren suchen finden herunterladen lesen",adjective:"neu neue neuer neues alt große großer kostenlos kostenloser deutsch deutsche letzte letzten national international",adverb:"heute gestern morgen jetzt online schnell live"},
 fr:{service:"le la les un une des du de à au aux en dans sur sous avec sans pour par et ou mais ne pas est sont ce cette ces qui que",noun:"météo actualités nouvelles prévisions match football basket hockey jeu jeux championnat équipe résultat résultats film série cinéma musique concert neige pluie hiver été jour année mois semaine prix billet billets ville aéroport train sport élection élections finale fête bourse marché euro dollar",verb:"acheter vendre regarder télécharger savoir trouver jouer gagner perdre lire voir",adjective:"nouveau nouvelle nouveaux nouvelles ancien ancienne grand grande gratuit gratuite français française dernier dernière national international",adverb:"aujourd'hui hier demain maintenant vite rapidement directement"},
 it:{service:"il lo la i gli le un uno una del della di da a al alla in con su per tra fra e o ma non che è sono",noun:"meteo notizie previsioni partita calcio basket gioco giochi campionato squadra risultato risultati film serie cinema musica concerto neve pioggia inverno estate giorno anno mese settimana prezzo biglietti città aeroporto treno sport elezioni finale festa borsa mercato euro dollaro",verb:"comprare vendere guardare scaricare sapere trovare giocare vincere perdere leggere vedere",adjective:"nuovo nuova nuovi nuove vecchio grande gratuito gratuita italiano italiana ultimo ultima nazionale internazionale",adverb:"oggi ieri domani adesso ora online subito velocemente"},
 es:{service:"el la los las un una unos unas del de a al en con sin por para sobre entre y o pero no que es son se",noun:"tiempo clima noticias pronóstico partido partidos fútbol baloncesto juego juegos campeonato equipo resultado resultados película serie cine música concierto nieve lluvia invierno verano día año mes semana precio entradas boletos ciudad aeropuerto tren deporte elecciones final fiesta bolsa mercado euro dólar",verb:"comprar vender ver mirar descargar saber encontrar jugar ganar perder leer buscar",adjective:"nuevo nueva nuevos nuevas viejo grande gratis gratuito gratuita español española último última nacional internacional",adverb:"hoy ayer mañana ahora rápidamente directamente"},
 pt:{service:"o a os as um uma uns umas do da dos das de em no na nos nas com sem por para sobre entre e ou mas não que é são",noun:"tempo clima notícias previsão jogo jogos futebol basquete campeonato equipe time resultado resultados filme série cinema música show concerto neve chuva inverno verão dia ano mês semana preço ingressos cidade aeroporto trem esporte eleições final festa bolsa mercado euro dólar",verb:"comprar vender assistir ver baixar saber encontrar jogar ganhar perder ler buscar",adjective:"novo nova novos novas velho grande grátis gratuito gratuita brasileiro brasileira último última nacional internacional",adverb:"hoje ontem amanhã agora rapidamente diretamente"},
 tr:{service:"ve veya ama ile için de da bir bu şu o değil mi mı mu mü ne nasıl",noun:"hava haber haberler tahmin maç maçlar futbol basketbol oyun oyunlar şampiyona takım sonuç sonuçlar film dizi sinema müzik konser kar yağmur kış yaz gün yıl ay hafta fiyat bilet şehir havalimanı tren spor seçim final bayram borsa piyasa dolar euro",verb:"almak satmak izlemek indirmek öğrenmek bulmak oynamak kazanmak kaybetmek okumak",adjective:"yeni eski büyük ücretsiz türk son ulusal uluslararası",adverb:"bugün dün yarın şimdi hemen çevrimiçi hızlı canlı"},
 uk:{service:"в у на за із з до від під над про для при через та і й або але не ні що як це є був була були",noun:"погода новини прогноз курс долар гривня євро матч футбол хокей гра ігри чемпіонат серіал фільм кіно музика концерт сніг дощ зима літо весна осінь день рік місяць тиждень результати розклад квитки ціна магазин карта місто аеропорт потяг спорт вибори фінал команда свято ринок біржа",verb:"купити продати дивитися завантажити дізнатися знайти грати перемогти виграти програти читати",adjective:"новий нова нове нові старий великий український безкоштовний останній головний міжнародний",adverb:"сьогодні вчора завтра зараз онлайн швидко безкоштовно"},
 kk:{service:"мен және немесе бірақ үшін туралы дейін кейін да де та те емес бұл сол бар жоқ",noun:"ауа райы жаңалық жаңалықтар болжам матч футбол хоккей ойын чемпионат команда нәтиже нәтижелер фильм сериал кино музыка концерт қар жаңбыр қыс жаз көктем күз күн жыл ай апта баға билет қала әуежай пойыз спорт сайлау финал мереке нарық теңге доллар еуро",verb:"сатып алу сату көру жүктеу табу ойнау жеңу оқу",adjective:"жаңа ескі үлкен тегін қазақ соңғы ұлттық халықаралық",adverb:"бүгін кеше ертең қазір жылдам тікелей"},
 hi:{service:"का की के में से पर और या लेकिन लिए तक को नहीं है हैं था थे यह वह जो कि",noun:"मौसम समाचार खबर खबरें मैच क्रिकेट फुटबॉल खेल टीम परिणाम फिल्म संगीत सिनेमा बारिश बर्फ सर्दी गर्मी दिन साल महीना सप्ताह कीमत टिकट शहर हवाईअड्डा ट्रेन चुनाव फाइनल बाजार रुपया डॉलर",verb:"खरीदना बेचना देखना डाउनलोड करना जानना ढूंढना खेलना जीतना हारना पढ़ना",adjective:"नया नई नए पुराना बड़ा मुफ्त भारतीय अंतिम राष्ट्रीय अंतरराष्ट्रीय",adverb:"आज कल अभी जल्दी तुरंत ऑनलाइन"},
 ja:{service:"の に は が を と で へ も から まで や ない です ます",noun:"天気 ニュース 予報 試合 サッカー 野球 バスケ ゲーム 大会 チーム 結果 映画 ドラマ 音楽 コンサート 雪 雨 冬 夏 日 年 月 週間 価格 チケット 市 空港 電車 スポーツ 選挙 決勝 祝日 株 市場 円 冷蔵庫 自主 回収 地震",verb:"買う 売る 見る 探す 遊ぶ 勝つ 負ける 読む",adjective:"新しい 古い 大きい 無料 最終 最新 国内 国際",adverb:"今日 昨日 明日 今 すぐ オンライン"},
 ko:{service:"은 는 이 가 을 를 에 의 와 과 로 으로 에서 도 만 부터 까지 하고 그리고 또는",noun:"날씨 뉴스 예보 경기 축구 야구 농구 게임 대회 팀 결과 영화 드라마 음악 콘서트 눈 비 겨울 여름 날 년 월 주 가격 티켓 도시 공항 기차 스포츠 선거 결승 휴일 주식 시장 원 지진 냉장고",verb:"사다 팔다 보다 찾다 하다 이기다 지다 읽다 검색하다",adjective:"새로운 오래된 큰 무료 최신 마지막 국내 국제",adverb:"오늘 어제 내일 지금 바로 온라인 빠르게"},
 zh:{service:"的 了 在 和 与 或 但 不 是 为 对 从 到 及 被",noun:"天气 新闻 预报 比赛 足球 篮球 棒球 游戏 团队 结果 电影 电视剧 音乐 演唱会 雪 雨 冬天 夏天 日 年 月 周 价格 门票 城市 机场 火车 体育 选举 决赛 节日 股票 市场 地震 冰箱 召回",verb:"购买 卖 看 下载 知道 找到 玩 赢 输 阅读 搜索",adjective:"新 旧 大 免费 最新 国内 国际",adverb:"今天 昨天 明天 现在 立即 在线"},
 kn:{service:"ಮತ್ತು ಅಥವಾ ಆದರೆ ಈ ಅದು ಇಲ್ಲ ಗೆ ನಲ್ಲಿ ಜೊತೆ",noun:"ಹವಾಮಾನ ಸುದ್ದಿ ಪಂದ್ಯ ಕ್ರಿಕೆಟ್ ಫುಟ್ಬಾಲ್ ಆಟ ತಂಡ ಫಲಿತಾಂಶ ಸಿನಿಮಾ ಸಂಗೀತ ಮಳೆ ಚಳಿ ಬೇಸಿಗೆ ದಿನ ವರ್ಷ ತಿಂಗಳು ವಾರ ಬೆಲೆ ಟಿಕೆಟ್ ನಗರ ರೈಲು ಚುನಾವಣೆ ಮಾರುಕಟ್ಟೆ",verb:"ನೋಡು ಖರೀದಿಸು ಹುಡುಕು ಗೆಲ್ಲು ಓದು",adjective:"ಹೊಸ ಹಳೆಯ ದೊಡ್ಡ ಉಚಿತ ಕೊನೆಯ",adverb:"ಇಂದು ನಿನ್ನೆ ನಾಳೆ ಈಗ"},
 bn:{service:"এবং বা কিন্তু এই ওই এর কে থেকে জন্য মধ্যে না হয়",noun:"আবহাওয়া খবর সংবাদ ম্যাচ ক্রিকেট ফুটবল খেলা দল ফলাফল সিনেমা গান বৃষ্টি শীত গ্রীষ্ম দিন বছর মাস সপ্তাহ দাম টিকিট শহর ট্রেন নির্বাচন বাজার",verb:"কেনা বিক্রি দেখা খোঁজা খেলা পড়া",adjective:"নতুন পুরনো বড় বিনামূল্যে শেষ",adverb:"আজ গতকাল আগামীকাল এখন"},
 ta:{service:"மற்றும் அல்லது ஆனால் இந்த அந்த இல்லை இல் உடன்",noun:"வானிலை செய்தி கிரிக்கெட் கால்பந்து போட்டி விளையாட்டு அணி முடிவு படம் இசை மழை பனி நாள் ஆண்டு மாதம் வாரம் விலை நகரம் ரயில் தேர்தல் சந்தை",verb:"வாங்க விற்க பார்க்க தேட படிக்க",adjective:"புதிய பழைய பெரிய இலவச கடைசி",adverb:"இன்று நேற்று நாளை இப்போது"},
 te:{service:"మరియు లేదా కానీ ఈ ఆ కాదు లో తో కోసం",noun:"వాతావరణం వార్తలు క్రికెట్ ఫుట్‌బాల్ ఆట పోటీ జట్టు ఫలితం సినిమా సంగీతం వర్షం మంచు రోజు సంవత్సరం నెల వారం ధర టికెట్ నగరం రైలు ఎన్నికలు మార్కెట్",verb:"కొనడం అమ్మడం చూడటం వెతకడం చదవడం",adjective:"కొత్త పాత పెద్ద ఉచిత చివరి",adverb:"ఈరోజు నిన్న రేపు ఇప్పుడు"}
};
const globalNames="google youtube whatsapp instagram facebook microsoft apple amazon netflix tesla samsung sony toyota nissan honda adidas nike bmw volkswagen spotify tiktok chatgpt openai fifa uefa nba nfl nhl bbc cnn nytimes reuters fifa";
function localeFor(text,geo){
 if(/\p{Script=Hangul}/u.test(text))return "ko";
 if(/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(text))return "ja";
 if(/\p{Script=Han}/u.test(text))return geo==="JP"?"ja":"zh";
 if(/\p{Script=Devanagari}/u.test(text))return "hi";
 if(/\p{Script=Kannada}/u.test(text))return "kn";
 if(/\p{Script=Bengali}/u.test(text))return "bn";
 if(/\p{Script=Tamil}/u.test(text))return "ta";
 if(/\p{Script=Telugu}/u.test(text))return "te";
 if(/\p{Script=Cyrillic}/u.test(text))return geo==="UA"?"uk":geo==="KZ"&&/[әғқңөұүһі]/iu.test(text)?"kk":"ru";
 const locale=localeByGeo[geo]||"en";
 return /^[\p{Script=Latin}\p{M}\p{N}\p{P}\p{Z}]+$/u.test(text)&&["ru","uk","kk","hi","ja","ko"].includes(locale)?"en":locale;
}
function makeLexicon(d){
 const words=new Map();
 for(const [tag,items] of Object.entries(d))for(const word of items.split(/\s+/u))if(word&&!words.has(word))words.set(word,tag);
 return words;
}
const localeWords=new Map(Object.entries(extraDictionaries).map(([locale,data])=>[locale,makeLexicon(data)]));
const knownNames=new Set(globalNames.split(" "));
const wordsByTag=new Map();for(const [key,words] of Object.entries(dictionaries))for(const word of words.split(" "))if(!wordsByTag.has(word))wordsByTag.set(word,key);
// Conservative, lightweight suffix hints. These are not morphological parsers.
const suffixRules={
 de:{adverb:"erweise wärts",noun:"ungen ung heiten heit keiten keit schaften schaft ismus ismen tion tionen ität itäten",adjective:"licher liche lich ischer ische isch baren bare bar losen lose los",verb:"ieren ierte ierten iert"},
 fr:{adverb:"iquement eusement ablement iblement amment emment",noun:"tions tion sions sion ités ité ismes isme tudes tude ances ance ences ence",adjective:"euses euse eux iques ique ables able ibles ible",verb:"iser ifier issent issant aisser aient èrent"},
 it:{adverb:"mente",noun:"zioni zione sioni sione menti mento ismi ismo ezze ezza",adjective:"abili abile ibili ibile osi oso ose osa istici istico istiche istica",verb:"zzando zzendo ando endo izzato izzata"},
 es:{adverb:"mente",noun:"ciones ción siones sión dades dad tudes tud ismos ismo",adjective:"osos oso osas osa ables able ibles ible ísticos ísticas ístico ística",verb:"izando ificando iendo aron ieron arán erán irán arían erían irían"},
 pt:{adverb:"mente",noun:"ções ção sões são dades dade ismos ismo mentos mento",adjective:"osos oso osas osa áveis ável íveis ível ísticos ísticas ístico ística",verb:"izando ificando ando endo indo aram eram iram"},
 tr:{adverb:"casına cesine",noun:"cılık cilik culuk cülük lık lik luk lük",adjective:"sız siz suz süz",verb:"mak mek ıyor iyor uyor üyor acak ecek"},
 uk:{adverb:"енько ечки",noun:"ння ття ість ості ство ством ція ції цій ниця ниці ник ника",adjective:"ський ська ське ські зький зька зьке зькі цький цька цьке цькі овий ова ове ові ний ного ному",verb:"тися тись ювати увати ити ати яти ють ються ається ується"},
 kk:{adverb:"ынша інше",noun:"шылық шілік керлік герлік хана",adjective:"сыз сіз ғыш гіш",verb:"атын етін йтын йтін ылды ілді"},
 hi:{adverb:"पूर्वक",noun:"पन ताओं करण वाद",adjective:"शील मय रहित",verb:"करना होना देना लेना"},
 ja:{noun:"主義 学者 学校 性 化 学 館 者",adjective:"的 らしい っぽい",verb:"する した して された します ました ません"},
 ko:{adverb:"적으로 스럽게",noun:"주의 학자 학과 학 성",adjective:"스럽다 스러운 답다 다운 적인",verb:"되다 된다 됐다 되는 했습니다 했다 한다"},
 zh:{noun:"主义 主义者 学家 学者 性 论 学 者",adjective:"化的 性的 式的"},
 kn:{adverb:"ವಾಗಿ",noun:"ತನ ಗಾರ ಗಾರಿಕೆ ಿಕೆ",verb:"ಿಸಲು ಿಸುತ್ತಿದೆ"},
 bn:{adverb:"ভাবে",noun:"ত্ব বাদ তা",adjective:"মূলক জনক",verb:"ছিল ছেন বেন"},
 ta:{adverb:"மாக",noun:"த்துவம் வியல் மை",adjective:"மான",verb:"கிறது கிறார்கள் கின்றது"},
 te:{adverb:"ంగా",noun:"త్వం తనం శాస్త్రం",adjective:"మైన",verb:"స్తున్నాడు స్తున్నారు స్తోంది"}
};
const suffixLists=new Map(Object.entries(suffixRules).map(([locale,groups])=>[locale,Object.entries(groups).map(([tag,suffixes])=>[tag,suffixes.split(" ")])]));
function suffixHint(word,locale){
 const rules=suffixLists.get(locale);if(!rules)return null;
 const compact=word.normalize("NFC");
 if(!/^\p{L}[\p{L}\p{M}]*$/u.test(compact))return null;
 const minimumStem=["ja","zh","ko"].includes(locale)?1:2;
 for(const [tag,suffixes] of rules)for(const suffix of suffixes){
  if(compact.endsWith(suffix)&&Array.from(compact.slice(0,-suffix.length).match(/\p{L}/gu)||[]).length>=minimumStem)return tag;
 }
 return null;
}
// Длинные поисковые имена с неизвестной грамматикой не получают случайную категорию.
// Compact dictionaries for frequent news, finance, sport and entertainment queries.
const addedVocabulary={
 en:{noun:'cricket bank fund fuel footballer player coach manager president minister court courts law lawyer assets pension moon christmas eve airline airlines airport flight flights strike salary tax taxes bitcoin crypto oil gas diesel inflation interest rate rates budget debt war peace treaty earthquake fire flood storm hurricane typhoon power energy security flaw recall university student students council election vote votes bankruptcy prison worker workers job jobs holiday school health hospital company business money economy stock exchange earnings share shares medal cup tournament championship score scores draw goal goals concert album song singer actor actress trailer episode season release update sale discount fulltime overtime schedule pregnancy',verb:'freeze freezes frozen close closing closed open opening cancel cancelled canceled suspend suspended announce announced arrest arrested dies died resign resigned return returns rise rises falling fall falls',adjective:'full lunar solar total partial financial economic political general public private severe heavy strong cold warm hot daily annual local global official social federal supreme electric diesel',adverb:'tonight worldwide',service:'vs versus'},
 ru:{noun:'банк банка банки банке фонд фонда топливо топлива футболист футболиста футболисты область области аренда аренды нейтралитет нейтралитета декабрь декабря биткоин биткоина криптовалюта нефть газа газ зарплата пенсия пенсии налог налоги активы активов работник работники работника работнику суд суда суде адвокат закон закона президент президента министр министра правительство правительства университет университета студент студенты студента самолёт самолет самолета рейс рейса авиакомпания авиакомпании луна луны полнолуние затмение чемпион чемпионата лига лиги клуб клуба клубы металлург трактор война войны мир мира экономика экономики инфляция инфляции ставка ставки авария аварии пожар пожара наводнение землетрясение шторм штормовое предупреждение школы школа больница здоровье компания компании бизнес бизнеса деньги денег акция акции акций праздник праздника рождество рождения актёр актер актера актриса певец певица песня песни альбом серии сезон сезона обновление дата декабря января февраля марта апреля мая июня июля августа сентября октября ноября',adjective:'дизельный дизельная дизельное дизельные полный полная полное полные замороженный замороженные международный международная международное международные валютный валютная валютное валютные ленинградская ленинградской смоленская смоленской социальное социальный социальная российская российской финансовый финансовая финансовые',verb:'заморозили заморожены закроют закрыли закрыт закрыта открыли отменили отменён отменен умер погиб назначили арестовали задержали',service:'против'},
 uk:{noun:'банк банку фонд фонду пальне паливо оренда оренди грудень грудня біткоїн нейтралітет нейтралітету область області уряд зарплата пенсія студент університет',adjective:'валютний валютна міжнародна міжнародне міжнародні дизельний дизельне',verb:'заморозили заморожені'},
 es:{noun:'letrado letrados cortes corte abogado abogados trabajador trabajadora trabajadores gasolina combustible pensión pension pensiones prisión activos huelga luna navidad neutralidad alquiler banco fondo inflación acciones avión vuelos',adjective:'mayor mayores generales general lleno llena completo completa lunar congelado congelados congeladas',verb:'congelar congelan congelados'},
 pt:{noun:'prisão pensão trabalhador trabalhadora trabalhadores ativos banco fundo combustível gasolina natal lua inflação ações voo voos',adjective:'cheia cheio lunar congelado congelada congelados',verb:'congelar congelam'},
 fr:{noun:'banque fonds carburant gazole pétrole grève retraite pension actifs travailleur travailleuse travailleurs lune noël avion vols inflation faillite',adjective:'pleine plein lunaire gelé gelés',verb:'geler gelés'},
 de:{noun:'bank fonds kraftstoff diesel rente renten vermögen arbeitnehmer arbeitnehmerin mond weihnachten streik inflation insolvenz',adjective:'voll voller volle lunar gefroren'},
 it:{noun:'banca fondo carburante gasolio pensione lavoratore lavoratrice lavoratori beni luna natale sciopero decreto neutralità inflazione bancarotta',adjective:'piena pieno lunare congelato congelati'},
 tr:{noun:'banka fon yakıt mazot emeklilik maaş varlıklar işçi çalışan ay enflasyon',adjective:'dolu dondurulmuş'},
 ko:{noun:'학생회장 회장 학생 대학 학교 대통령 총리 의원 노동자 연금 은행 기금 자산 연료 경유 보름달 크리스마스 파업 물가',adjective:'국제적인 금융'},
 ja:{noun:'学生 会長 大学 年金 銀行 基金 燃料 軽油 満月 クリスマス ストライキ 凍結 首相 大統領'},
 zh:{noun:'学生 会长 大学 养老金 银行 基金 燃料 柴油 满月 圣诞节 罢工 冻结 总理 总统'}
};
for(const [locale,groups] of Object.entries(addedVocabulary)){
 const lexicon=localeWords.get(locale)||new Map();
 for(const [tag,text] of Object.entries(groups))for(const word of text.split(' '))lexicon.set(word,tag);
 localeWords.set(locale,lexicon);
}
// Names are matched as phrases, so lower-case RSS titles do not erase identity.
const entityAliases=[
 'sri lanka','sri lankan','qatar airways','al nassr','al-nassr','al ahli','al-ahli','al-ahli saudi','аль-наср','аль-ахли джидда','olympiakos','olympiacos','олимпиакос','aek','аек','lakers','warriors','mavericks','celtics','real madrid','barcelona','manchester united','manchester city','liverpool','arsenal','chelsea','tottenham','juventus','inter milan','bayern munich','paris saint-germain','joventut','bnei herzliya',
 'united states','united kingdom','south korea','north korea','new zealand','south africa','saudi arabia','hong kong','new york','los angeles','san francisco','san antonio','springfield','sri lanka','kerala','mexico','qatar','singapour','singapore','румыния','румунія','вірменія','костанай','джидда','ленинградская область','смоленская область','роскомнадзор','международный валютный фонд','міжнародний валютний фонд',
 'rui costa','keira knightley','mert müldür','anna gondola','joe russo','michael jordan','karan johar','david benedict','cliff booth','ilia topuria','alberto núñez feijóo','hande erçel','sabrina sato','mithat bülent özmen','michael smith','anil kapoor','lily collins','sam altman','robert redford','ralph fiennes','clint eastwood','sigourney weaver','andy roddick','elina switolina','elina svitolina','victor manuel','víctor manuel','pierluigi diaco','tomaso montanari','guido castelli','isaiah joe','nikola milenković','sarah santaolalla','sarah cooper','cooper flagg','zaccharie risacher','brandin podziemski','morez johnson jr','skaugum','kirkcaldy','werwulf','playstation','playstation store','grand theft auto','grand theft auto online','gta','netflix','chatgpt','openai','google','youtube','apple','microsoft','tesla','tiktok','instagram','spotify','amazon','fifa','uefa','ufc','nba','nfl','nhl','bbc','cnn','nytimes','reuters','btc-echo','제주대','심형탁','이언주','허경영','김용빈','佐藤 佐奈','佐藤佐奈','豊永 阿紀','豊永阿紀','田中 稔','田中稔','ウォール街','सुचित्रा बांदेकर'
];
const givenNames=new Set(('michael david john james robert william thomas richard joseph daniel matthew anthony mark donald steven paul andrew joshua kevin brian george edward ronald timothy jason jeffrey ryan jacob gary nicholas eric jonathan stephen larry justin benjamin samuel alexander patrick jack dennis jerry tyler aaron adam nathan peter zachary douglas henry carl ethan walter christian jeremy keith roger terry sean austin jesse dylan albert philip bruce ralph roy eugene russell louis bobby vincent billy joe sam tom andy chris nick alex karan anil raj rajesh amit amir aamir arjun vijay ajay shah rui mert mithat bülent guido pierluigi tomaso alberto víctor victor xavier francis nikola elina keira anna sarah sabrina lily hande sigourney nayara rebecca maria maría mary jennifer linda patricia elizabeth barbara susan jessica karen nancy lisa betty margaret sandra ashley kimberly emily donna michelle carol amanda melissa deborah stephanie rebecca sharon laura cynthia kathleen amy angela shirley brenda emma olivia sophia ava isabella charlotte amelia harper evelyn abigail sofia ella camila aria scarlett victoria madison luna grace chloe penelope riley zoey nora hannah lily eleanor hazel ellie violet aurora natalie emilia stella lucy hannah natalia clément brandin zaccharie').split(' '));
const normalizeToken=word=>word.normalize('NFC').toLowerCase().replace(/[’]/g,"'");
const aliasCache=new Map();
function classifyPhrase(text,geo){
 const items=segments(text,geo).map(text=>({text,tag:classify(text,geo)}));
 const normalized=items.map(item=>normalizeToken(item.text));
 const locale=localeFor(text,geo);
 let aliases=aliasCache.get(locale);
 if(!aliases){aliases=entityAliases.map(alias=>segments(alias,geo).map(normalizeToken)).sort((a,b)=>b.length-a.length);aliasCache.set(locale,aliases);}
 for(let start=0;start<items.length;start++)for(const alias of aliases){
  if(alias.every((word,index)=>normalized[start+index]===word)){
   for(let index=start;index<start+alias.length;index++)if(!['number','punct'].includes(items[index].tag))items[index].tag='name';
   break;
  }
 }
 // Require a neighbouring unknown word: a common first name alone is insufficient.
 for(let index=0;index<items.length-1;index++){
  if(givenNames.has(normalized[index])&&['unknown','name'].includes(items[index].tag)&&items[index+1].tag==='unknown'&&/^\p{L}[\p{L}\p{M}'’-]*$/u.test(items[index+1].text)){
   items[index].tag='name';items[index+1].tag='name';
  }
 }
 return items;
}


for(const [locale,groups] of Object.entries({
 en:{noun:'series poll polls leak leaks drone drones caregiver caregivers bill bid bids law laws cannabis cbd model models app apps technology science report reports deal deals result semifinal semifinals concert tour crash outage christmas eve easter halloween halloween',adjective:'familiar family political presidential parliamentary international',adverb:'tonight',service:'vs versus'},
 ru:{noun:'перемирие перемирия дроны дрон беспилотник беспилотники футболист футболиста футболисты футболіст штурм кандидат кандидаты рейтинг голосование опрос утечка утечки законопроект строительство',adjective:'новогодний новогодняя рождественский рождественская',verb:'арестован арестована'},
 uk:{noun:'футболіст футболіста перемирʼя перемир’я'},
 it:{noun:'legge caregiver familiari sondaggio sondaggi decreto pensioni'},
 es:{noun:'encuesta encuestas ley cuidador cuidadores drones'},
 fr:{noun:'sondage sondages loi aidant aidants drones'},
 tr:{service:'neresi'},
 ja:{noun:'ケーキ クリスマス 対'}
})){
 const lexicon=localeWords.get(locale)||new Map();
 for(const [tag,text]of Object.entries(groups))for(const word of text.split(' '))lexicon.set(word,tag);
 localeWords.set(locale,lexicon);
}
entityAliases.push(
 'harry potter','panayotis pascot','mourad battikh','tash peterson','olimpia milano','paris','galatasaray','muş','galatasaray muş','emirates','mentana','tom dundon','russell hoult','afonso figueiredo','emre belözoğlu','tordesillas','finland','meryl streep','anne hathaway','faizon brandon','cyril hanouna','joel huiqui','maccabi tel aviv','anadolu efes','roblox','yenibelde','bnei herzliya','barcelona','real madrid','atletico madrid','atlético madrid','real sociedad','athletic bilbao','betis','sevilla','valencia','villarreal','osasuna','espanyol','girona','getafe','rayo vallecano','mallorca','celta vigo','levante','elche','oviedo','liverpool','arsenal','chelsea','tottenham','everton','leeds united','newcastle united','aston villa','west ham','bournemouth','brighton','brentford','crystal palace','fulham','nottingham forest','sunderland','burnley','wolves','wolverhampton','manchester city','manchester united','bayern','bayern munich','borussia dortmund','bayer leverkusen','eintracht frankfurt','rb leipzig','stuttgart','werder bremen','wolfsburg','hoffenheim','mainz','augsburg','freiburg','hamburg','cologne','heidenheim','inter','inter milan','ac milan','napoli','roma','lazio','juventus','atalanta','bologna','fiorentina','torino','udinese','cagliari','parma','lecce','sassuolo','psg','marseille','lyon','monaco','lille','rennes','lens','nice','strasbourg','nantes','benfica','porto','sporting','braga','ajax','psv','feyenoord','fenerbahçe','fenerbahce','beşiktaş','besiktas','trabzonspor','galatasaray','olympiakos','olympiacos','panathinaikos','paok','aek athens','dynamo','spartak','zenit','cska','lokomotiv','rubin','krasnodar','dinamo','ростов','ростова','манчестер сити','манчестер юнайтед','олимпиакос','олимпиакос пирей','аек','аек афины','зе­нит','зенит','спартак','цска','динамо','локомотив','рубин','краснодар','металлург мг','трактор','торпедо','авангард','ак барс','салават юлаев','адмирал','амур','сибирь','северсталь','денис спицов','один дома','уефа','al nasr','аль-наср','аль-ахли','al-ahli','al-nassr','ai','werwulf','モロゾフ','佐藤 佳奈','佐藤佳奈','坂倉 将吾','坂倉将吾','二宮 和也','二宮和也','アル・アハリ・ジッダ','アル・ナスル','김희애','मार्को जानसेन','ക്രിസ്റ്റ്യാനോ റൊണാൾഡോ','ക്രിസ്റ്റ്യാനോ റൊണാള്ഡോ',
 'alcaraz','sinner','djokovic','sabalenka','swiatek','gauff','medvedev','zverev','rune','shelton','tsitsipas','rublev','musetti','ruud','paolini','rybakina','pegula','osaka','raducanu','messi','ronaldo','mbappé','mbappe','haaland','bellingham','neymar','yamal','salah','vinicius','vinícius','lewandowski','modric','modrić','kane','wirtz','musiala','palmer','saka','foden','de bruyne','dončić','doncic','jokić','jokic','curry','wembanyama','tatum','antetokounmpo','giannis','lebron','durant','shai',
 'golden state warriors','los angeles lakers','boston celtics','dallas mavericks','new york knicks','brooklyn nets','miami heat','chicago bulls','cleveland cavaliers','detroit pistons','indiana pacers','milwaukee bucks','atlanta hawks','orlando magic','washington wizards','charlotte hornets','toronto raptors','philadelphia 76ers','denver nuggets','minnesota timberwolves','oklahoma city thunder','portland trail blazers','utah jazz','phoenix suns','sacramento kings','los angeles clippers','houston rockets','memphis grizzlies','new orleans pelicans','san antonio spurs',
 'knicks','nets','cavaliers','pistons','pacers','bucks','hawks','magic','wizards','hornets','raptors','76ers','nuggets','timberwolves','thunder','blazers','jazz','suns','kings','clippers','rockets','grizzlies','pelicans','spurs'
);
for(const name of ['harry panayotis mourad tash jordi afonso emre enrico sasa cyril joel faizon meryl anne denis dennis rafael roger novak carlos jannik taylor taylor lewis max charles lando oscar george kimi fernando sergio lebron luka nikola giannis shai steph stephen kevin victor anthony devin jalen ja zion lamelo paolo franz alperen cooper lionel cristiano kylian erling jude lamine mohamed vinicius pedri gavi raphinha rodrygo ousmane lautaro julian julián alexis luis luís joão joao bruno bernardo rui miguel diogo ruben rúben ricardo gonzalo diego pablo pedro josé jose juan carlos antonio francisco manuel alberto javier ángel angel sergio raúl raul iván ivan dani hugo leo marc marco marcos mateo lucas martín martin santiago sebastian sebastián tomás tomas nicolás nicolas juan ignacio facundo matías matias agustin agustín lautaro thiago luciano ezequiel christian cristian gabriel henrik sven hans lars niels johan jonas bjorn björn sander casper mads viktor jens erik oliver noah luca matteo lorenzo francesco alessandro leonardo federico edoardo giovanni andrea davide giuseppe salvatore antonello giacomo simone stefano roberto fabio luciano luca giulio paolo enzo luigi franco philippe jean pierre françois francois emmanuel michel nicolas olivier laurent pascal dominique thierry luc patrice yann yannick loïc loic léo theo théo rémi remi sébastien sebastien bastien florian arthur romain vincent benoit benoît maël mael mehdi karim rachid hakim yassine yassin mohamed mohammed muhammad ahmed ali omar amir hassan hussein ibrahim ismail youssef yusuf farid walid tarik tariq samir nabil salim salem khalid mustafa mehmet ahmet ali can cem kerem burak serkan erkan hakan oğuz oguz onur uğur ugur umut murat kenan barış baris kılıç kilic ilker tolga tuncay volkan yasin ozan okan arda kaan berat mert emre emir enes ege gökhan gokhan bülent bulent mitat mithat selim efe erdem osman hayri engin tamer cenk batu berk alp doruk ruhi levent sinan nihal ebru ayşe ayse fatma zeynep elif esra seda sibel banu gökçe gokce hande hazal demet beren neslihan serena venus iga aryna coco elena jasmine jessica naomi emma mirra diana daria darya ekaterina elina anna anastasia maria sofia marta paula karolina barbora belinda ons maddison madison danielle donna jelena petra caroline simona victoria veronika carolina beatriz luisa gabriela sara sára clara julia júlia ana isabel ines inés inês irene laura lucia lucía lucie alice alicia mariana leticia letícia bruna giovanna gisele adriana larissa luana luiza natasha natalia natália carla andrea daniela valentina antonella francesca giulia chiara elisa beatrice giorgia aurora greta martina ludovica alessia federica sophie chloé chloe camille léa lea louise manon margot charlotte amelie amélie juliette amelie élise elise mathilde audrey delphine céline celine sandrine véronique veronique faustine léonie leonie emilie émily katie kate katherine kathryn kathleen catherine caitlin caitlyn mary marie margaret meghan meg helen ellen eleanor elizabeth liz beth jane janet jennifer jen julie judy judith carol caroline carolyn christine christina kristina kristen kirsten kelly kerry shannon erin megan molly lucy lily lillian lilly isla freya maisie millie daisy poppy ruby florence harriet matilda georgia imogen elsie evie phoebe becky rachel rebecca rosie rose willow esme penelope primrose siobhan aoife niamh saoirse aisling sinead orla ciara cillian killian declan seamus conor connor ronan fionn finlay finley finn owen eoin dylan rhys rory reece gareth graham angus alistair iain ewan calum callum cameron dougal hugh hugo rupert rupert benedict nicholas dominic joshua josh tim simon andy andrew stuart stewart jon johnny johnathan denzel damon leonard leonardo brad bradley matt christian christopher chris clive cliff clint harrison mark marshall morgan terrence terry wayne warren wesley woody avery quinn rowan river skyler hunter logan mason carter grayson dave dan danny dennis cole chase aiden aidan adrian antonio enrique esteban eduardo ernesto felipe fernando gustavo hector héctor horacio iván israel jorge josué joshua leonel leonardo lisandro luciano mario mauricio maximiliano miguel nelson patricio renato rodrigo rubén ruben salvador serafín serafin valentin valentín vicente walter alejandro armando benito cesar césar darío dario elías elias fabián fabian',
 'александр алексей андрей антон артём артем борис вадим валентин валерий василий виктор виталий владимир владислав вячеслав геннадий георгий глеб григорий даниил данил денис дмитрий евгений егор иван игорь илья кирилл константин лев леонид максим марат марк матвей михаил никита николай олег павел пётр петр роман руслан семён семен сергей станислав степан тимофей тимур фёдор федор эдуард юрий ярослав алёна алена алина алиса анастасия анна валентина валерия вера вероника виктория галина дарья диана ева евгения екатерина елена елизавета жанна злата инна ирина карина кира кристина ксения лариса лилия любовь людмила маргарита марина мария милана надежда наталья наталия нина оксана олеся ольга полина светлана софия софья таисия тамара татьяна ульяна юлия яна анджелина брэд леонардо кристофер майкл джон джеймс роберт уильям ричард джозеф дэвид том кевин брайан джордж николас патрик джастин бенджамин сэм сам тимоти джейсон дональд джонни бенедикт харрисон мора']){for(const word of name.split(/\s+/u))if(word)givenNames.add(word);}

for(const word of 'darts rugby tennis contract striker goalkeeper midfielder defender'.split(' '))localeWords.get('en').set(word,'noun');
for(const word of 'показатель показателя календарь календаря нефтехимик'.split(' '))localeWords.get('ru').set(word,'noun');
localeWords.get('ja').set('対','service');
for(const word of 'adele adèle никола карло salavat салават'.split(' '))givenNames.add(word);
entityAliases.push('нефтехимик','салават юлаев','gen z');
function classify(w,geo){
 const locale=localeFor(w,geo),l=w.normalize("NFC").toLocaleLowerCase(locale);if(/^\p{N}+(?:[.,:/-]\p{N}+)*$/u.test(w))return "number";
 if(!/[\p{L}\p{N}]/u.test(w))return "punct";
 const local=localeWords.get(locale);if(local?.has(l))return local.get(l);
 if(knownNames.has(l))return "name";
 if(wordsByTag.has(l))return wordsByTag.get(l);
 if(/^\p{Lu}{2,}$/u.test(w))return "name";
 if(locale==="ru"&&/^[а-яё]+$/i.test(w)){if(/(ться|тись|чься|ться|еть|ить|овать|ироваться|ется|ются|ился|илась|или|ает|яют|евать)$/u.test(l))return "verb";if(/(ский|ская|ское|ские|ный|ная|ное|ные|овый|овая|овое|овые|чий|чая|чее|ый|ую|ая|ое|ее)$/u.test(l))return "adjective";if(/(ость|ение|ание|ция|ство|тель|ник|ница|мент|изм)$/u.test(l))return "noun";}
 if(locale==="en"&&/^[a-z]+$/i.test(w)){if(/(ly)$/u.test(l))return "adverb";if(/(tion|ment|ness|ship|ism|ity|ance|ence)$/u.test(l))return "noun";if(/(ous|able|ible|ical|less|ful)$/u.test(l))return "adjective";if(/(ing|ed)$/u.test(l))return "verb";}
 const hint=suffixHint(l,locale);if(hint)return hint;
 if(/^\p{Lu}/u.test(w)&&/[\p{Ll}]/u.test(w))return "name";
 return "unknown";
}
const countryNames={"RU":"Россия","US":"США","GB":"Великобритания","CA":"Канада","AU":"Австралия","DE":"Германия","FR":"Франция","IT":"Италия","ES":"Испания","BR":"Бразилия","IN":"Индия","JP":"Япония","KR":"Южная Корея","TR":"Турция","KZ":"Казахстан","UA":"Украина"};
const regionCache=new Map();
const tokens=[];
let state="idle",runId=0;
const ADD_DELAY=85,REMOVE_DELAY=65;
const pause=ms=>new Promise(resolve=>setTimeout(resolve,ms));
function basicSegments(str){const re=/[\p{N}]+(?:[.,:/-][\p{N}]+)*|[\p{L}\p{M}\p{N}]+(?:['’][-\p{L}\p{M}\p{N}]+|-[\p{L}\p{M}\p{N}]+)*|[^\s]/gu;return (str.match(re)||[]).filter(w=>!/^\p{Cf}+$/u.test(w));}
const segmenters=new Map();
function segments(str,geo){
 const locale=localeFor(str,geo);
 if(!["ja","zh","ko","hi","kn","bn","ta","te"].includes(locale)||typeof Intl.Segmenter!=="function")return basicSegments(str);
 let segmenter=segmenters.get(locale);
 if(!segmenter){segmenter=new Intl.Segmenter(locale,{granularity:"word"});segmenters.set(locale,segmenter);}
 return Array.from(segmenter.segment(str),part=>basicSegments(part.segment)).flat();
}
const target=$("phrase"),plus=$("add"),meta=$("meta"),created=$("created");
function reserveMetadata(){
 if(!meta.classList.contains("hidden"))return;
 const date=new Date();
 created.dateTime=date.toISOString();
 created.textContent=date.toLocaleDateString("ru-RU",{day:"2-digit",month:"2-digit",year:"numeric"})+" · "+date.toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
 meta.classList.add("reserve");meta.classList.remove("hidden");
}
function showMetadata(){
 if(!tokens.length)return;
 meta.classList.remove("reserve");
}
function hideMetadata(){meta.classList.add("hidden");meta.classList.remove("reserve");created.textContent="";}
const minus=document.createElement("button");
minus.type="button";minus.className="token control reverse";
minus.setAttribute("aria-label","Очистить слова");
function setState(next){
 state=next;plus.disabled=next!=="idle";
 if(next==="filling"){
  minus.classList.add("reserve");minus.disabled=true;target.append(minus);
 }else if(next==="full"){
  minus.classList.remove("reserve");minus.disabled=false;target.append(minus);showMetadata();
 }else{
  minus.remove();
  if(next==="clearing")meta.classList.add("reserve");
  else if(next==="idle")hideMetadata();
 }
}
function fits(){
 const canvas=$("canvas"),cs=getComputedStyle(canvas);
 const metaHeight=meta.classList.contains("hidden")?0:meta.offsetHeight+parseFloat(getComputedStyle(meta).marginTop);
 const h=canvas.clientHeight-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom)-metaHeight;
 const w=canvas.clientWidth-parseFloat(cs.paddingLeft)-parseFloat(cs.paddingRight);
 return target.getBoundingClientRect().height<=h+.25&&target.scrollWidth<=w+1;
}
function finishFill(){
 setState("full");$("status").textContent="Заполнение завершено";
}
function fitViewport(){
 if(state!=="full"&&state!=="filling")return;
 let trimmed=false;
 // A narrower viewport may show fewer words, but the font never changes.
 while(tokens.length&&!fits()){tokens.pop().el.remove();trimmed=true;}
 if(!tokens.length)hideMetadata();
 if(trimmed&&state==="filling")finishFill();
}
function addToken(word,geo){
 const text=typeof word==="string"?word:word.text;
 const el=document.createElement("span"),tag=typeof word==="string"?classify(text,geo):word.tag;
 el.className="token";el.textContent=text;el.style.background=categories[tag][1];
 el.setAttribute("aria-label",text+": "+categories[tag][0]);
 tokens.push({text,geo,el});target.insertBefore(el,minus);reserveMetadata();
 // Reserve the last control, then fill until the next word would overflow.
 if(!fits()){tokens.pop();el.remove();if(!tokens.length)hideMetadata();return true;}
 return false;
}
async function readRegion(geo){
 const cached=regionCache.get(geo);
 if(cached&&Date.now()-cached.loaded<180000)return cached.data;
 const response=await fetch("/api/trends?geo="+encodeURIComponent(geo));
 const data=await response.json();if(!response.ok)throw new Error(data.error||"RSS недоступен");
 if(!Array.isArray(data.items)||!data.items.length)throw new Error("В ленте нет запросов");
 regionCache.set(geo,{data,loaded:Date.now()});return data;
}
function shuffle(arr){for(let i=arr.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[arr[i],arr[j]]=[arr[j],arr[i]];}return arr;}
async function getPhrase(cycle){
 const all=Object.keys(countryNames).filter(geo=>geo!==cycle.lastGeo);
 const candidates=shuffle(all);
 for(const geo of candidates.slice(0,3)){
  try{
   const data=await readRegion(geo);
   const options=data.items.filter(item=>!cycle.usedTitles.has(item.title)&&segments(item.title,geo).length);
   const items=options.length?options:data.items.filter(item=>segments(item.title,geo).length);
   if(!items.length)continue;
   const item=items[Math.floor(Math.random()*items.length)];
   cycle.lastGeo=geo;cycle.usedTitles.add(item.title);
   return {geo,words:classifyPhrase(item.title,geo)};
  }catch{}
 }
 throw new Error("Не удалось получить тренды. Попробуй ещё раз.");
}
async function fill(){
 if(state!=="idle")return;
 $("error").classList.add("hidden");const cycle={id:++runId,lastGeo:null,usedTitles:new Set()};
 setState("filling");
 $("status").textContent="Заполнение";
 try{
  let pending=getPhrase(cycle).catch(error=>({error}));
  while(state==="filling"&&cycle.id===runId){
   const phrase=await pending;
   if(state!=="filling"||cycle.id!==runId)return;
   if(phrase.error)throw phrase.error;
   // Fetch the next phrase while words from this phrase are being placed.
   pending=getPhrase(cycle).catch(error=>({error}));
   for(const word of phrase.words){
    if(state!=="filling"||cycle.id!==runId)return;
    if(addToken(word,phrase.geo)){finishFill();return;}
    await pause(ADD_DELAY);
   }
  }
 }catch(error){
  if(state!=="filling"||cycle.id!==runId)return;
  if(tokens.length)setState("full");else setState("idle");
  $("error").textContent=error.message;$("error").classList.remove("hidden");$("status").textContent="Лента недоступна";
 }
}
async function clearWords(){
 if(state!=="full")return;
 $("error").classList.add("hidden");setState("clearing");$("status").textContent="Очистка";
 while(tokens.length){
  tokens.pop().el.remove();
  await pause(REMOVE_DELAY);
 }
 setState("idle");hideMetadata();$("status").textContent="";
}
plus.addEventListener("click",fill);
minus.addEventListener("click",clearWords);
if(typeof ResizeObserver!=="undefined"){const ro=new ResizeObserver(fitViewport);ro.observe($("canvas"));}else window.addEventListener("resize",fitViewport);
</script></body></html>`;
