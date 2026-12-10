'use strict';
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const href = value => {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password ? url.href : ''; }
  catch { return ''; }
};
const external = (url, label, className = '') => {
  const link = href(url);
  return link ? `<a class="${className}" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${label}</a>` : label;
};
const kst = new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const dateOnly = new Intl.DateTimeFormat('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',weekday:'short'});
const dateLabel = (value, onlyDate = false) => {
  const d = new Date(value);
  return Number.isFinite(+d) ? (onlyDate ? dateOnly : kst).format(d) : '날짜 미확인';
};
const koTeam = new Map(Object.entries({
  'Everton':'에버튼','Fulham':'풀럼','Brighton & Hove Albion':'브라이턴','Nottingham Forest':'노팅엄 포리스트',
  'Sunderland':'선덜랜드','Manchester City':'맨체스터 시티','Leeds United':'리즈 유나이티드',
  'Aston Villa':'애스턴 빌라','Liverpool':'리버풀','Arsenal':'아스널','Chelsea':'첼시',
  'Tottenham Hotspur':'토트넘','Manchester United':'맨체스터 유나이티드','Newcastle United':'뉴캐슬',
  'Bournemouth':'본머스','Brentford':'브렌트퍼드','Crystal Palace':'크리스털 팰리스',
  'West Ham United':'웨스트햄','Wolverhampton Wanderers':'울버햄프턴','Burnley':'번리',
  'Coventry City':'코번트리 시티','Ipswich Town':'입스위치 타운'
}));
const views = ['all','fixtures','squad','news','transfers','fans','podcasts','history','chants','grounds','sources'];
let view = 'all';
let provider = 'all';
let feed;
const source = key => feed?.sources?.[key] || [];
const validItems = items => items.filter(item => href(item.url));
const sorted = items => items.sort((a,b) => Date.parse(b.date) - Date.parse(a.date));
function unique(items) {
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const links = new Set(), titles = new Set();
  return validItems(items).filter(item => {
    const identity = new URL(item.url);
    identity.hash = '';
    for (const key of [...identity.searchParams.keys()]) if (key.startsWith('utm_') || key === 'at_medium') identity.searchParams.delete(key);
    const title = normalize(item.title);
    if (links.has(identity.href) || titles.has(title)) return false;
    links.add(identity.href);
    titles.add(title);
    return true;
  });
}
function fresh(item) {
  const span = 48 * 60 * 60 * 1000;
  const published = Date.parse(item.date), seen = Date.parse(item.firstSeen), now = Date.now();
  return published <= now && seen <= now && now - published < span && now - seen < span;
}
const teamName = item => koTeam.get(item.name) || item.name;
function teamBadge(item) {
  const id = item.id || source('standings').find(row => row.name === item.name)?.id;
  return /^\d+$/.test(id || '') ? `<img class="team-badge" src="https://a.espncdn.com/i/teamlogos/soccer/500/${id}.png" alt="" width="24" height="24">` : '';
}

function matchResult(match) {
  if (!match?.completed || !/^\d+$/.test(match.home.score) || !/^\d+$/.test(match.away.score)) return '';
  const delta = Number(match.home.score) - Number(match.away.score);
  const atHome = match.home.id === '368' || match.home.name === 'Everton';
  if (!delta) return 'draw';
  return (atHome ? delta : -delta) > 0 ? 'win' : 'loss';
}
const resultLabel = {win:'승',draw:'무',loss:'패'};

function standingsPanel() {
  const rows = source('standings');
  const body = rows.length ? `<p class="standings-note">ESPN 기준${feed.status?.standings === 'stale' ? ' · 마지막으로 확인한 순위' : ''}</p>
    <div class="standings-scroll" role="region" aria-label="프리미어리그 순위표" tabindex="0"><table class="standings-table">
      <thead><tr>${['순위','팀','경기','승','무','패','득실','승점'].map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(row=>`<tr${row.id==='368'?' class="everton-row"':''}><td>${esc(row.rank)}</td>
        <th scope="row"><span class="standing-team">${teamBadge(row)}${esc(teamName(row))}</span></th>
        <td>${esc(row.played)}</td><td>${esc(row.wins)}</td><td>${esc(row.draws)}</td><td>${esc(row.losses)}</td>
        <td>${row.difference > 0 ? '+' : ''}${esc(row.difference)}</td><td><strong>${esc(row.points)}</strong></td></tr>`).join('')}</tbody>
    </table></div>` : '<p class="empty">아직 순위표를 불러오지 못했어요.</p>';
  return panel('프리미어리그 순위표', body);
}

function matchCard(match, next, small = false) {
  if (!match) return `<h2>${next?'다음 경기':'최근 경기'}</h2><p class="empty">확인된 경기 정보가 없어요.</p>`;
  const title = next ? '다음 경기' : '최근 경기';
  const score = match.completed && match.home.score !== '' && match.away.score !== '' ? esc(match.home.score)+' : '+esc(match.away.score) : 'vs';
  const team = item => `<span class="match-team">${teamBadge(item)}<span>${esc(teamName(item))}</span></span>`;
  const result = matchResult(match);
  return `<div class="match-header">${small?'':`<h2>${title}</h2>`}<span>프리미어리그 · ${match.home.name === 'Everton' ? '홈':'원정'}</span>${result ? `<span class="result-label" aria-label="에버튼 ${resultLabel[result]}">${resultLabel[result]}</span>` : ''}</div>
    <div class="match-teams">${team(match.home)}<strong class="match-score">${score}</strong>${team(match.away)}</div>
    <small>${dateLabel(match.at, !match.timeKnown)} · KST${match.timeKnown?'':' · 킥오프 미정'}${match.ground?' · '+esc(match.ground):''}</small>
    ${external(match.url,match.completed?'경기 기록':'경기 정보','match-link')}`;
}
function localized(item, field) {
  return item.ko?.[field] ? esc(item.ko[field]) : `<span lang="en">${esc(item[field])}</span>`;
}

function article(item, transfer, showSummary = true, showThumbnail = false) {
  const label = transfer && item.transfer ?
    `<span class="pill ${item.transfer === '공식 발표'?'official':item.transfer === '루머·관측'?'rumour':''}">${esc(item.transfer)}</span>` : '';
  const thumb = showThumbnail && href(item.thumbnail);
  return `<article class="feed-item${thumb ? ' has-news-thumbnail' : ''}"><div class="feed-copy"><div class="meta"><span>${esc(item.source)}</span><time datetime="${esc(item.date)}">${dateLabel(item.date, true)}</time>
    ${fresh(item)?'<span class="pill new">NEW</span>':''}${label}</div>
    <h3>${external(item.url,localized(item,'title'))}</h3>${showSummary && item.summary && item.summaryQuality !== 'omit' ? `<p>${localized(item,'summary')}</p>` : ''}</div>
    ${thumb ? `<img class="news-thumbnail" src="${esc(thumb)}" loading="lazy" alt="" width="108" height="70">` : ''}</article>`;
}
function panel(title, body, next = '') {
  return `<section class="panel"><div class="panel-heading"><h2>${title}</h2>${next ? `<button type="button" data-go="${next}">더 보기</button>`:''}</div>${body}</section>`;
}
function articleList(items, max, transfer = false, compact = false, leadSummary = false, showThumbnails = false) {
  return items.length ? items.slice(0,max).map((item,index)=>article(item,transfer,!compact || (leadSummary && index === 0),showThumbnails)).join('') :
    '<p class="empty">현재 확인된 소식이 없어요.</p>';
}
function newsPanel(home) {
  const items = sorted(unique([...(provider !== 'media' || home ? source('official'):[]),
    ...(provider !== 'club' || home ? [...source('echo'),...source('bbc')]:[])]));
  const filters = home ? '' : '<div class="filters" aria-label="뉴스 출처">' +
    [['all','전체'],['club','구단 공식'],['media','현지 매체']].map(([key,label])=>`<button type="button" data-provider="${key}" aria-pressed="${provider===key}">${label}</button>`).join('')+'</div>';
  return panel('최신 뉴스',filters+articleList(items,home?6:35,false,home,true,true),home?'news':'');
}
function transferPanel(home) {
  const items = sorted(unique(['official','echo','bbc','toffeeweb','grandoldteam'].flatMap(source).filter(item=>item.transfer)));
  return panel('이적·계약 소식',articleList(items,home?3:24,true,home),home?'transfers':'');
}
function fanPanel(home) {
  const items = sorted(unique([...source('grandoldteam'),...source('toffeeweb')]));
  const links = '<p class="source-note">에버튼 팬 매체의 글을 모았어요. '+
    external('https://www.reddit.com/r/Everton/','r/Everton 토론 열기','fan-link')+'</p>';
  return panel('팬 반응',links+articleList(items,home?3:22,false,home),home?'fans':'');
}
const pods = ['blueroom','royalblue','toffeetv','evertonia','clubpod'];
function duration(value) {
  if (!value) return '';
  const parts = String(value).split(':').map(Number);
  if (!parts.every(n=>Number.isFinite(n)&&n>=0)) return '';
  const seconds = parts.reduce((total,n)=>total*60+n,0);
  return seconds ? Math.ceil(seconds/60)+'분':'';
}
function podCard(pod) {
  const [lead,...more] = pod.episodes;
  return `<article class="pod-card"><header><h3>${external(pod.url,esc(pod.name))}</h3>${pod.official?'<span class="pill official">구단 공식</span>':''}</header>
    <p class="episode-title">${external(lead.url,localized(lead,'title'))}</p>
    ${lead.summary && lead.summaryQuality !== 'omit' ? `<p class="episode-summary">${localized(lead,'summary')}</p>` : ''}
    <div class="meta"><time datetime="${esc(lead.date)}">${dateLabel(lead.date,true)}</time><span>${esc(duration(lead.duration))}</span></div>
    <div class="pod-actions">${href(lead.audio)?`<button type="button" data-audio="${esc(href(lead.audio))}">바로 듣기</button>`:''}${external(pod.url,'Apple Podcasts')}</div>
    <div class="player"></div>
    ${more.length?`<details><summary>이전 에피소드</summary>${more.map(item=>`<p>${external(item.url,localized(item,'title'))}</p>${item.summary && item.summaryQuality !== 'omit' ? `<p class="episode-summary">${localized(item,'summary')}</p>` : ''}`).join('')}</details>`:''}</article>`;
}
function podcastPanel(home) {
  const found = pods.map(source).filter(pod=>pod.episodes?.length);
  const body = found.length ? `<div class="pod-grid">${found.slice(0,home?3:found.length).map(podCard).join('')}</div>` :
    '<p class="empty">현재 확인된 영어 팟캐스트가 없어요.</p>';
  return panel('영어 팟캐스트',body,home?'podcasts':'');
}
function fixtures() {
  const group = (title,list,next) => panel(title,list.length ? `<div class="fixture-list">${list.map(match=>`<article class="match-card" data-result="${matchResult(match)}">${matchCard(match,next,true)}</article>`).join('')}</div>` :
    '<p class="empty">확인된 경기가 없어요.</p>');
  return `<div class="fixture-grid">${group('최근 결과',source('recent'),false)}${group('예정 경기',source('upcoming'),true)}</div>`;
}

function lineupRows(players, formation) {
  const expected = formation.split('-').map(Number);
  if (!expected.length || expected.some(n => !Number.isInteger(n) || n < 1) ||
      expected.reduce((total,n)=>total+n,0) !== 10) return [];
  const groups = [
    /^G(K)?$/, /^(?:LB|RB|LWB|RWB|CB|CD|SW|D)(?:-|$)/,
    /^(?:DM|CDM)(?:-|$)/, /^(?:LM|RM|CM|M)(?:-|$)/,
    /^(?:AM|CAM)(?:-|$)/, /^(?:F|CF|ST|LW|RW)(?:-|$)/
  ];
  const classify = (player) => groups.findIndex(pattern=>pattern.test(player.role));
  const grouped = groups.map((_, index)=>players.filter(player=>classify(player) === index)).filter(row=>row.length);
  if (grouped.length !== expected.length+1 || grouped[0][0]?.role[0] !== 'G' ||
      grouped.some((row,i)=>row.length !== [1,...expected][i])) return [];
  const position = role => role.startsWith('L') || role.endsWith('-L') ? -1 :
    role.startsWith('R') || role.endsWith('-R') ? 1 : 0;
  return grouped.reverse().map(row=>row.sort((a,b)=>position(a.role)-position(b.role)));
}

function playerPhoto(player) {
  if (/^portraits\/[a-f0-9-]{36}\.webp$/.test(player.photoLocal || '')) return './'+player.photoLocal;
  const url = href(player.photo);
  return url && new URL(url).hostname === 'images.gc.evertonfcservices.co.uk' ? url : '';
}

function lineupPlayer(player) {
  const photo = playerPhoto(player);
  const portrait = photo ?
    `<img class="player-picture" src="${esc(photo)}" alt="" loading="lazy" width="46" height="46">` : '';
  return `<li class="lineup-player" title="${esc(player.name)}" aria-label="${esc(player.name+ ' '+player.number)}">
    <span class="player-avatar"><span aria-hidden="true">${esc(player.number || '–')}</span>${portrait}</span>
    <span class="player-name">${esc(player.short || player.name)}</span>
  </li>`;
}

function lineupPanel() {
  const lineup = feed?.sources?.lineup;
  if (!lineup || lineup.starters?.length !== 11) {
    return panel('선발 라인업', '<p class="empty">확인된 선발 명단이 없어요.</p>');
  }
  const match = lineup.match;
  const opponent = match.home.name === 'Everton' ? match.away.name : match.home.name;
  const rows = lineupRows(lineup.starters, lineup.formation || '');
  const image = rows.length ?
    `<div class="lineup-pitch"><div class="pitch-lines" aria-hidden="true"><span></span></div>
      ${rows.map(row=>`<ul class="lineup-row">${row.map(lineupPlayer).join('')}</ul>`).join('')}
    </div>` :
    `<p class="source-note">세부 배치가 확인되지 않아 선발 명단을 표시해요.</p>
     <ul class="lineup-list">${lineup.starters.map(lineupPlayer).join('')}</ul>`;
  const detail = esc(koTeam.get(opponent) || opponent) + '전 · ' + dateLabel(match.at,true);
  return panel('선발 라인업',
    `<div class="lineup-meta"><span>${detail}</span>${lineup.formation?`<strong class="pill">${esc(lineup.formation)}</strong>`:''}</div>` +
    (feed.status?.lineup === 'stale' ? '<p class="source-note">최근 확인된 선발 명단이에요.</p>' : '') +
    image + `<p class="lineup-credit">${external(lineup.url,'ESPN 선발 명단')} <span>· </span>${external('https://www.evertonfc.com/teams/men','선수 사진 Everton FC')}</p>`);
}

document.addEventListener('error', event => {
  if (event.target.matches?.('.player-picture')) event.target.remove();
}, true);

function matchRail() {
  return `<div class="match-rail">
    <section class="matches" aria-label="프리미어리그 경기">
      <article class="match-card" id="latest-match" data-result="${matchResult(source('recent')[0])}">${matchCard(source('recent')[0],false)}</article>
      <article class="match-card next" id="next-match">${matchCard(source('upcoming')[0],true)}</article>
    </section>
    ${lineupPanel()}
  </div>`;
}

const positions = new Map([
  ['Goalkeeper','골키퍼'], ['Defender','수비수'], ['Midfielder','미드필더'], ['Forward','공격수']
]);
const positionName = value => positions.get(value) || '포지션 미확인';
const clubSquadUrl = 'https://www.evertonfc.com/teams/men';

function squadPortrait(player, lazy = true) {
  const url = playerPhoto(player);
  return `<span class="squad-portrait" aria-hidden="true"><span>${esc(player.number || 'E')}</span>${
    url ? `<img class="squad-picture" src="${esc(url)}" alt="" ${lazy?'loading="lazy"':''}>` : ''
  }</span>`;
}

function squadPage() {
  const squad = source('squad').slice().sort((a,b) => (Number(a.number)||100)-(Number(b.number)||100));
  const groups = [...positions.entries(),['','포지션 미확인']];
  return `<section class="squad-page">
    <header class="squad-heading"><div><h1>선수단</h1><p>에버튼 남자 1군${squad.length?` · ${squad.length}명`:''}</p></div>
      ${external(clubSquadUrl,'구단 공식 선수단 ↗')}</header>
    ${squad.length ? groups.map(([key,label]) => {
      const players = squad.filter(p => key ? p.position === key : !positions.has(p.position));
      if (!players.length) return '';
      return `<section class="squad-group"><h2>${label} <span>${players.length}</span></h2>
        <ul class="squad-grid">${players.map(p => `<li><button class="squad-card" data-player="${esc(p.id)}">
          ${squadPortrait(p)}<span class="squad-card-label"><b>${esc(p.number ? '#'+p.number : '—')}</b><span>${esc(p.name)}</span></span>
        </button></li>`).join('')}</ul></section>`;
    }).join('') : '<p class="empty">구단 선수단 정보를 아직 가져오지 못했어요.</p>'}
  </section>`;
}

const seoulDate = new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Seoul',year:'numeric',month:'2-digit',day:'2-digit'});
function ageLabel(birth) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birth || '')) return '미확인';
  const today = Object.fromEntries(seoulDate.formatToParts(new Date()).map(({type,value}) => [type,value]));
  const age = Number(today.year)-Number(birth.slice(0,4))-(`${today.month}-${today.day}` < birth.slice(5) ? 1 : 0);
  return `만 ${age}세 · ${birth}`;
}

function seasonTable(player) {
  if (!player.stats?.length) return '<p class="empty">확인된 시즌 기록이 없어요.</p>';
  const metrics = player.position === 'Goalkeeper'
    ? [['STRT','선발'],['CS','클린시트'],['SV','선방'],['GA','실점']]
    : [['STRT','선발'],['G','득점'],['A','도움']];
  return `<div class="squad-table" role="region" aria-label="시즌별 통계 표" tabindex="0"><table>
    <thead><tr>${['시즌','클럽','대회',...metrics.map(([,label])=>label)].map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead>
    <tbody>${player.stats.map(row=>`<tr><th scope="row">${esc(row.season)}</th><td>${esc(row.team)}</td><td>${esc(row.league || '—')}</td>
      ${metrics.map(([key])=>`<td>${esc(row[key] ?? '—')}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

let playerOpener;
function openPlayer(button) {
  const player = source('squad').find(entry => entry.id === button.dataset.player);
  if (!player) return;
  const facts = [
    ['나이 / 생년월일',ageLabel(player.birth)], ['국적',player.country],
    ['키',player.height && `${player.height} cm`], ['몸무게',player.weight && `${player.weight} kg`],
    ['에버튼 합류',player.joined], ['에버튼 데뷔',player.debut]
  ];
  $('player-details').innerHTML = `<header class="squad-detail-head">
    ${squadPortrait(player,false)}<div><p class="squad-position">${esc(player.number?'#'+player.number+' · ':'')}${positionName(player.position)}</p>
      <h2 id="player-title">${esc(player.name)}</h2>${external(player.url,'구단 프로필 ↗')}</div></header>
    <dl class="squad-facts">${facts.map(([label,value])=>`<div><dt>${label}</dt><dd>${esc(value || '미확인')}</dd></div>`).join('')}</dl>
    <section class="squad-detail-section"><h3>클럽 경력</h3>
      <p class="squad-note">확인된 소속팀${player.statsUrl?' · ESPN 기록 기준':''}</p>
      <ul class="squad-clubs">${(player.clubs?.length ? player.clubs : ['Everton']).map(club=>`<li>${esc(club)}</li>`).join('')}</ul>
      ${player.bio ? `<p class="squad-bio" lang="en">${esc(player.bio)}</p>` : ''}
    </section>
    <section class="squad-detail-section"><h3>시즌별 통계</h3>
      <p class="squad-note">ESPN에서 확인할 수 있는 클럽별 대회 기록이에요. 대회에 따라 제공되는 통계가 달라요.</p>
      ${seasonTable(player)}${player.statsUrl?external(player.statsUrl,'ESPN 기록 보기 ↗','squad-source'):''}
    </section>`;
  playerOpener = button;
  $('player-dialog').showModal();
  $('player-dialog').scrollTop = 0;
}

$('player-dialog').addEventListener('close', () => playerOpener?.focus());
document.addEventListener('error', event => {
  if (event.target.matches?.('.squad-picture,.team-badge')) event.target.hidden = true;
  if (event.target.matches?.('.news-thumbnail')) {
    event.target.closest('.feed-item').classList.remove('has-news-thumbnail');
    event.target.remove();
  }
}, true);

const heritageSources = {
  club: ['Everton FC · 구단 역사','https://www.evertonfc.com/club/history'],
  honours: ['Everton FC · 구단 우승 기록','https://www.evertonfc.com/club/history/club-honours'],
  goodison: ['Everton FC · Goodison Park 기록','https://www.evertonfc.com/club/goodison-park-1878-2025'],
  dean: ['Everton FC · Dixie Dean','https://www.evertonfc.com/club/history/players-and-managers/everton-giants/dixie-dean'],
  kendall: ['Everton FC · Howard Kendall','https://www.evertonfc.com/club/history/players-and-managers/managers/howard-kendall'],
  royle: ['Everton FC · Joe Royle','https://www.evertonfc.com/club/history/players-and-managers/managers/joe-royle'],
  fa: ['The FA · FA컵 역대 우승팀','https://www.thefa.com/competitions/thefacup/fa-cup-finals'],
  stadium: ['Premier League · Hill Dickinson Stadium','https://www.premierleague.com/en/clubs/11/everton/stadium'],
  catterick: ['Everton FC · Harry Catterick','https://www.evertonfc.com/club/history/players-and-managers/managers/harry-catterick'],
  moyes: ['Everton FC · David Moyes','https://www.evertonfc.com/club/history/players-and-managers/managers/david-moyes'],
  wiki: ['Wikipedia · 에버튼 구단 역사','https://en.wikipedia.org/wiki/History_of_Everton_F.C.'],
  bbcEurope: ['BBC Sport · Villarreal전','https://news.bbc.co.uk/sport2/hi/football/europe/4171224.stm'],
  bbcFinal: ['BBC Sport · 2009년 FA컵 결승','https://news.bbc.co.uk/sport2/hi/football/fa_cup/7939980.stm'],
};

const leagueTitles = ['1890–91','1914–15','1927–28','1931–32','1938–39','1962–63','1969–70','1984–85','1986–87'];
const faTitles = ['1905–06','1932–33','1965–66','1983–84','1994–95'];
const charityShields = ['1928','1932','1963','1970','1984','1985','1986 (공동)','1987','1995'];

const milestones = [
  [1878,'1878','구단의 시작','리버풀의 St Domingo’s 교회 공동체에서 출발한 팀이 이듬해 Everton이라는 이름을 쓰기 시작했어요.','club'],
  [1888,'1888','풋볼 리그 창립','에버튼은 잉글랜드 풋볼 리그의 12개 창립 구단 중 하나였어요.','club'],
  [1892,'1892','Goodison Park로 이전','Anfield를 떠나 Goodison Park에 자리 잡았어요. 이곳은 이후 130년 넘게 남자 1군의 홈이었어요.','goodison'],
  [1928,'1927–28','Dixie Dean의 리그 60골','Dixie Dean이 한 시즌 리그 60골을 기록하며 에버튼의 1부 리그 우승을 이끌었어요.','dean'],
  [1954,'1954','1부 리그 복귀','1953–54시즌을 마치고 1부 리그로 돌아왔어요.','club'],
  [1966,'1966','두 골 차를 뒤집은 FA컵 결승','Sheffield Wednesday에 0–2로 뒤지다 3–2로 역전해 FA컵을 들어 올렸어요.','fa'],
  [1985,'1985','리그와 유럽 대회 동시 우승','Howard Kendall 감독 체제에서 1부 리그와 유러피언 컵위너스컵을 제패했어요. 유럽 대회 결승에서는 Rapid Wien을 3–1로 이겼어요.','kendall'],
  [1995,'1995','Joe Royle의 FA컵 우승','FA컵 결승에서 Manchester United를 1–0으로 꺾었어요. Paul Rideout이 결승골을 넣었어요.','royle'],
  [2025,'2025','Goodison에서 Hill Dickinson으로','5월 18일 Southampton전은 남자 1군의 Goodison Park 마지막 홈 경기였어요. 2025–26시즌부터 남자 1군은 Hill Dickinson Stadium에서 홈 경기를 치러요.','goodison','stadium'],
];
const historyChapters = [
  ['1878–1905','교회 팀에서 풋볼 리그 창립 구단으로',[
    '에버튼은 1878년 리버풀 St Domingo’s 교회 공동체에서 결성됐어요. 이듬해 지역 이름인 Everton을 팀명으로 채택했고, 1884년부터 Anfield를 홈으로 썼어요. 1888년에는 잉글랜드 풋볼 리그를 출범시킨 12개 팀에 이름을 올렸고, 1890–91시즌에 첫 리그 우승을 차지했어요.',
    'Anfield의 임대 문제를 둘러싼 갈등 끝에 에버튼은 1892년 Goodison Park로 옮겼어요. 에버튼이 떠난 Anfield를 홈으로 쓰기 위해 Liverpool FC가 결성되면서, 훗날 머지사이드 더비가 될 두 구단의 역사가 갈라졌어요.'
  ],['club','goodison','wiki']],
  ['1906–1939','FA컵 첫 우승과 Dixie Dean의 60골',[
    '에버튼은 1906년 Newcastle United를 1–0으로 꺾어 처음으로 FA컵을 들어 올렸어요. 제1차 세계대전으로 리그가 중단되기 직전인 1914–15시즌에는 두 번째 리그 우승을 차지했어요.',
    '1927–28시즌에는 Dixie Dean이 리그 39경기에서 60골을 넣어 팀을 우승으로 이끌었어요. 이후 2부로 강등되기도 했지만 1930–31시즌에 곧바로 승격했고, 복귀 첫해인 1931–32시즌에 다시 1부 정상에 올랐어요. 1933년 FA컵과 제2차 세계대전 전 마지막 시즌인 1938–39시즌 리그 우승도 이 시기 기록이에요.'
  ],['dean','fa','wiki']],
  ['1946–1960','전후 재건과 1부 복귀',[
    '제2차 세계대전으로 정규 리그가 중단된 뒤, 전쟁 전 우승팀을 그대로 이어가기는 어려웠어요. 1950–51시즌에 2부로 내려갔고, 1953–54시즌 마지막 경기에서 Oldham Athletic을 4–0으로 이겨 승격을 확정했어요. 이때의 복귀가 이후 장기간 1부에 머문 역사의 출발점이에요.'
  ],['club','wiki']],
  ['1961–1980','Harry Catterick과 중원의 Holy Trinity',[
    'Harry Catterick이 지휘한 에버튼은 1962–63시즌 리그에서 우승했어요. 1966년 FA컵 결승에서는 Sheffield Wednesday에 두 골을 먼저 내줬지만, Mike Trebilcock이 두 골로 따라붙고 Derek Temple이 결승골을 넣어 3–2로 뒤집었어요.',
    'Alan Ball, Howard Kendall, Colin Harvey는 중원에서 호흡을 맞추며 ‘Holy Trinity’로 불렸어요. 세 선수가 활약한 에버튼은 1969–70시즌 다시 리그 정상에 올랐어요. 이후 1970년대에는 1977년 리그컵 결승에 진출해 Aston Villa와 두 번의 재경기까지 치렀어요.'
  ],['catterick','fa','wiki']],
  ['1981–1987','Howard Kendall 체제의 전성기',[
    '선수 시절 중원의 핵심이었던 Howard Kendall이 감독으로 돌아온 뒤, 에버튼은 1984년 Watford를 2–0으로 꺾고 FA컵에서 우승했어요. 다음 시즌에는 잉글랜드 리그와 유러피언 컵위너스컵을 동시에 제패했어요. 유럽 대회 준결승에서는 Goodison Park에서 Bayern Munich을 3–1로 이겼고, 결승에서는 Rapid Wien에 같은 점수로 승리했어요.',
    '1985년 헤이젤 참사 뒤 잉글랜드 구단의 유럽 대회 참가가 금지되면서, 에버튼은 리그 우승으로 얻었어야 할 유러피언컵 출전 기회를 잃었어요. 국내에서는 1985–86시즌 리그와 FA컵에서 모두 준우승한 뒤 1986–87시즌 리그에서 다시 우승했어요.'
  ],['kendall','fa','wiki']],
  ['1988–2001','프리미어리그 출범과 1995년 FA컵',[
    '에버튼은 1992년 출범한 프리미어리그의 첫 시즌에 참가했어요. 1993–94시즌 최종전에서는 Wimbledon에 0–2로 뒤지다 3–2로 역전해 1부 잔류에 성공했어요.',
    '이듬해 Joe Royle이 이끈 에버튼은 1995년 FA컵 결승에서 Manchester United를 1–0으로 이겼어요. Paul Rideout의 결승골과 Neville Southall의 선방이 우승을 지켰어요. 수비와 압박을 앞세운 당시 팀은 ‘Dogs of War’라는 별명으로 불렸어요.'
  ],['royle','fa','wiki']],
  ['2002–2013','David Moyes, Wayne Rooney와 유럽 무대 도전',[
    '2002년 David Moyes가 감독으로 부임한 해, 16세 Wayne Rooney가 Arsenal전에서 결승골을 넣으며 이름을 알렸어요. Rooney가 떠난 뒤에도 에버튼은 2004–05시즌 프리미어리그를 4위로 마쳐 챔피언스리그 예선에 진출했어요. 본선 진출권을 두고 만난 Villarreal에는 패했어요.',
    'Moyes 체제의 에버튼은 2009년 FA컵 결승에 진출했어요. Louis Saha가 일찍 선제골을 넣었지만 Chelsea에 1–2로 역전패하며 준우승했어요.'
  ],['moyes','bbcEurope','bbcFinal','wiki']],
  ['2013–2025','상위권 도전에서 잔류 경쟁을 거쳐 새 홈으로',[
    'Roberto Martínez의 첫 시즌인 2013–14시즌에는 승점 72점으로 5위를 기록했어요. 이후 성적의 기복과 감독 교체가 이어졌고, 2022–23시즌에는 최종전에서 Bournemouth를 1–0으로 이겨 잔류를 확정했어요. 당시 결승골은 Abdoulaye Doucouré가 넣었어요.',
    'David Moyes가 2025년 1월 복귀했고, 5월 18일 남자 1군은 Southampton을 상대로 마지막 Goodison Park 홈 경기를 치렀어요. 2025–26시즌부터 남자 1군은 리버풀 부두의 Hill Dickinson Stadium으로 홈을 옮겼어요.'
  ],['moyes','goodison','stadium','wiki']],
];

const historyPhotos = {
  '1878–1905': [
    ['league-1891',559,365,'1891년, 첫 풋볼 리그 우승을 차지한 에버튼 선수단','Everton_fc_1891.jpg','작자 미상',''],
  ],
  '1906–1939': [
    ['fa-cup-1906',750,422,'1906년, 첫 FA컵 우승을 차지한 에버튼 선수단','Everton_fa_cup_1906.jpg','작자 미상',''],
  ],
  '1946–1960': [
    ['liverpool-1946',887,780,'1946년 리버풀 도심 항공사진. 전후 에버튼이 재건을 시작한 도시의 모습이에요.','Liverpool,_1946.png','Britain from Above · 작자 미상',''],
  ],
  '1961–1980': [
    ['alan-ball-1972',1000,780,'1972년 Alan Ball과 Bertie Mee. 에버튼의 ‘Holy Trinity’에서 활약한 Ball이 아스널로 이적한 뒤의 사진이에요.','Alan_Ball_and_Bertie_Mee.png','Rob Mieremet / Anefo · Nationaal Archief','by-sa/3.0/nl'],
  ],
  '1981–1987': [
    ['fa-cup-medals',527,780,'1984년 우승 메달이 포함된 에버튼의 FA컵 메달 컬렉션. 2004년 촬영.','Everton_fa_cup_winner_medals.JPG','Dr. David France','by-sa/3.0'],
  ],
  '1988–2001': [
    ['duncan-ferguson-1994',336,439,'1994년 Rangers 시절의 Duncan Ferguson. 에버튼에 합류하기 전 모습이에요.','Duncan_Ferguson_1994.png','Seasider53','by-sa/4.0'],
    ['fa-cup-final-1995',534,738,'1995년 FA컵 결승의 에버튼과 Manchester United 선발 배치도. 2009년 제작.','Everton_vs_Man_Utd_1995-05-20.svg','PeeJay','by-sa/4.0'],
  ],
  '2002–2013': [
    ['derby-2006',1040,780,'2006년 머지사이드 더비. Everton과 Liverpool 선수들이 공중볼을 다투는 모습이에요.','Merseyside_derby.jpg','Nigel Wilson','by/2.0'],
  ],
  '2013–2025': [
    ['goodison-2024',1050,591,'2024년 4월 21일, 옛 홈구장 Goodison Park에서 열린 Nottingham Forest전.','GoodisonApril2024.jpg','Biloblue','by-sa/4.0'],
    ['hill-dickinson-2025',1024,768,'2025년 10월 5일 리버풀 워터프런트에서 본 Hill Dickinson Stadium.','Hill_Dickinson_Stadium,_Liverpool_Waterfront_-_geograph.org.uk_-_8170881.jpg','David Dixon · Geograph Britain and Ireland','by-sa/2.0'],
  ],
};

function historyFigure([file,width,height,caption,source,credit,licence]) {
  const label = licence ? 'CC '+licence.toUpperCase().replace('/', ' ') : '퍼블릭 도메인';
  return `<figure class="history-figure${height>width?' portrait-format':''}">
    <img src="./history/${esc(file)}.webp" width="${width}" height="${height}" alt="" loading="lazy" decoding="async">
    <figcaption>${esc(caption)}<small>
      ${external('https://commons.wikimedia.org/wiki/File:'+encodeURIComponent(source),'원본 · Wikimedia Commons')}
      <span>${esc(credit)}</span>
      ${licence ? external('https://creativecommons.org/licenses/'+licence+'/',esc(label)) : esc(label)}
    </small></figcaption>
  </figure>`;
}

const trophyPoints = [
  ...leagueTitles.map((season,index)=>[Number(season.slice(0,4))+1,season,'1부 리그 우승',`에버튼의 통산 ${index+1}번째 잉글랜드 1부 리그 우승이에요.`,'honours']),
  ...faTitles.map((season,index)=>[Number(season.slice(0,4))+1,season,'FA컵 우승',`에버튼의 통산 ${index+1}번째 FA컵 우승이에요.`,'fa']),
  [1985,'1984–85','유러피언 컵위너스컵 우승','결승에서 Rapid Wien을 3–1로 이겼어요.','kendall'],
];
const historyPoints = [...milestones,...trophyPoints].sort((a,b)=>a[0]-b[0]);
const heritageLinks = keys => keys.map(key=>external(heritageSources[key][1],esc(heritageSources[key][0]))).join('');

function timelineDetail(point) {
  const [,date,title,text,...keys] = point;
  return `<p class="history-year">${esc(date)}</p><h3>${esc(title)}</h3><p>${esc(text)}</p><div class="heritage-links">${heritageLinks(keys)}</div>`;
}
function historyPage() {
  const honours = [
    ['잉글랜드 1부 리그',leagueTitles],['FA컵',faTitles],
    ['유러피언 컵위너스컵',['1984–85']],['FA 채리티 실드',charityShields]
  ];
  return `<div class="stack">
    <section class="panel heritage-panel">
      <header class="panel-heading"><h2>구단 역사</h2>${external(heritageSources.club[1],'구단 공식 역사','heritage-source')}</header>
      <p class="source-note">1878년 창단부터 새 홈구장까지. 연표의 포인트를 누르면 사건과 출처를 볼 수 있어요.</p>
      <div class="history-key"><span>주요 사건</span><span>우승</span></div>
      <div class="history-scroll" tabindex="0" role="region" aria-label="가로로 넘겨 보는 에버튼 연표">
        <ol class="history-track">${historyPoints.map((point,index)=>`<li><button type="button" class="history-point${trophyPoints.includes(point)?' trophy-point':''}" data-history-point="${index}" aria-pressed="${index===0}"><span>${esc(point[1])}</span><b>${esc(point[2])}</b></button></li>`).join('')}</ol>
      </div>
      <div id="history-detail" class="history-detail" aria-live="polite">${timelineDetail(historyPoints[0])}</div>
    </section>
    <section class="panel"><div class="panel-heading"><h2>남자 1군 우승 기록</h2></div>
      <div class="honours-grid">${honours.map(([name,years])=>`<article class="honour-card"><h3>${esc(name)}</h3><strong>${years.length}회</strong><p>${years.map(esc).join(' · ')}</p></article>`).join('')}</div>
      <div class="heritage-links">${heritageLinks(['honours','fa','kendall'])}</div>
    </section>
    <section class="panel"><div class="panel-heading"><h2>시대별로 읽는 에버튼</h2></div>
      <div class="history-chapters">${historyChapters.map(([years,title,paragraphs,keys])=>{
        const photos = historyPhotos[years] || [];
        return `<article class="history-chapter">
          <div class="history-chapter-copy">
            <p class="history-year">${esc(years)}</p><h3>${esc(title)}</h3>
            ${paragraphs.map(paragraph=>`<p>${esc(paragraph)}</p>`).join('')}
            <div class="heritage-links">${heritageLinks(keys)}</div>
          </div>
          ${photos.length?`<div class="history-figures${photos.length>1?' photo-pair':''}">${photos.map(historyFigure).join('')}</div>`:''}
        </article>`;
      }).join('')}</div>
    </section>
    <section class="panel"><div class="panel-heading"><h2>에버튼의 주요 사건</h2></div><ol class="milestone-list">${milestones.map(point=>`<li>${timelineDetail(point)}</li>`).join('')}</ol></section>
  </div>`;
}

const chantRecordings = [
  ['Spirit of the Blues','구단 이름을 외치고 에버튼을 향한 자부심을 노래하는 응원곡이에요.','Everton, Everton, Everton',
    'spirit-of-the-blues/1606227209?i=1606227214','AudioPreview126/v4/4c/cb/59/4ccb5969-4f42-3ca2-129a-5d7693fd5a13/mzaf_9377053742658394792.plus.aac.p.m4a'],
  ["It's a Grand Old Team",'오랜 팀의 역사와 팬의 애정을 노래하는 관중석 응원가예요.',"It's a grand old team to play for",
    'grand-old-team/307141472?i=307141747','AudioPreview115/v4/4e/26/ba/4e26baec-68b7-c5b8-3a80-e262ae53809f/mzaf_15086933501145977955.plus.aac.p.m4a'],
  ['Here We Go','The Everton Army 명의로 발매된 응원 음원이에요. 짧은 구절을 반복해 함께 따라 부르기 쉬워요.','Here we go, here we go, here we go',
    'here-we-go/202117218?i=202117263','AudioPreview221/v4/aa/11/41/aa114122-e31b-fcc3-b919-b528ec1d1630/mzaf_1182381805949039580.plus.aac.p.m4a'],
  ['Everton, Everton, Everton','팀 이름만 반복해서 외치는 관중석 구호예요. 팬 녹음 버전으로 리듬을 들어볼 수 있어요.','Everton! Everton! Everton!',
    'everton-everton-everton/1883325693?i=1883325695','AudioPreview211/v4/02/28/1c/02281cbc-d824-c085-d838-e57dd3de21d6/mzaf_1086566241336942455.plus.aac.p.m4a'],
  ['Z-Cars','선수 입장 때 들리는 에버튼의 상징적인 연주곡이에요.','',
    'theme-from-z-cars-everton-mix/1606227209?i=1606227210','AudioPreview116/v4/3e/85/64/3e8564e3-847d-3b24-3711-49a3f7d7db3c/mzaf_5283931101979709615.plus.aac.p.m4a'],
];
function chantsPage() {
  return panel('응원가', `<p class="source-note">짧은 가사 구절과 음원 미리듣기를 모았어요.</p><div class="chant-grid">${chantRecordings.map(([title,description,lyric,apple,preview])=>
    `<article class="pod-card chant-card"><h3 lang="en">${esc(title)}</h3><p>${esc(description)}</p>
    ${lyric?`<blockquote lang="en">${esc(lyric)}</blockquote>`:'<p class="source-note">가사 없는 연주곡</p>'}
    <div class="pod-actions"><button type="button" data-audio="https://audio-ssl.itunes.apple.com/itunes-assets/${esc(preview)}">미리듣기</button>
    ${external('https://music.apple.com/gb/album/'+apple,'Apple Music')}${external('https://www.youtube.com/results?search_query='+encodeURIComponent('Everton '+title),'YouTube에서 찾기')}</div><div class="player"></div></article>`
  ).join('')}</div>`);
}

function groundsPage() {
  const grounds = [
    ['Hill Dickinson Stadium','현재 남자 1군 홈 · 2025–26시즌부터',
      '리버풀 워터프런트의 Bramley-Moore Dock에 자리 잡은 홈구장이에요. 경기일 교통편과 입장 안내는 구단 안내에서 확인할 수 있어요.',
      historyPhotos['2013–2025'][1],heritageSources.stadium[1],'프리미어리그 구장 안내',
      'https://www.evertonfc.com/fans/matchday/travel-hub'],
    ['Goodison Park','남자 1군의 옛 홈 · 1892–2025',
      '에버튼이 130년 넘게 남자 1군 홈으로 사용한 구장이에요. 2025년 5월 Southampton전이 이곳에서 열린 남자 1군의 마지막 홈 경기였어요.',
      historyPhotos['2013–2025'][0],heritageSources.goodison[1],'구디슨 파크 공식 기록',
      'https://www.evertonfc.com/tours/goodison-park']
  ];
  return panel('구장', `<div class="ground-grid">${grounds.map(([name,period,details,photo,sourceUrl,sourceLabel,visitUrl])=>`
    <article class="ground-card"><h3 lang="en">${esc(name)}</h3><p class="history-year">${esc(period)}</p>
      ${historyFigure(photo)}<p>${esc(details)}</p>
      <div class="heritage-links">${external(sourceUrl,esc(sourceLabel))}
      ${external(visitUrl,'구단 방문 안내')}
      ${external('https://www.google.com/maps/search/?api=1&query='+encodeURIComponent(name+', Liverpool'),'지도에서 보기')}</div>
    </article>`).join('')}</div>`);
}

const newsSources = [
  ['경기·선수단',[
    ['경기 결과 · ESPN','https://www.espn.com/soccer/team/results/_/id/368/everton','recent'],
    ['예정 경기 · ESPN','https://www.espn.com/soccer/team/fixtures/_/id/368/everton','upcoming'],
    ['프리미어리그 순위 · ESPN','https://www.espn.com/soccer/standings/_/league/eng.1','standings'],
    ['에버튼 공식 선수단','https://www.evertonfc.com/teams/men','squad']
  ]],
  ['뉴스·팬 매체',[
    ['Everton FC','https://www.evertonfc.com/news','official'],
    ['BBC Sport','https://www.bbc.com/sport/football/teams/everton','bbc'],
    ['Liverpool Echo','https://www.liverpoolecho.co.uk/all-about/everton-fc/','echo'],
    ['ToffeeWeb','https://www.toffeeweb.com/','toffeeweb'],
    ['GrandOldTeam','https://www.grandoldteam.com/','grandoldteam']
  ]],
  ['팟캐스트', [
    ['The Blue Room','https://podcasts.apple.com/gb/podcast/id1172351002','blueroom'],
    ['Royal Blue','https://podcasts.apple.com/gb/podcast/id1109062967','royalblue'],
    ['Toffee TV','https://podcasts.apple.com/gb/podcast/id1476626321','toffeetv'],
    ['Evertonia','https://podcasts.apple.com/gb/podcast/id1608478467','evertonia'],
    ['The Official Everton Podcast','https://podcasts.apple.com/gb/podcast/id1313509882','clubpod']
  ]]
];
const feedStatusLabels = {ok:'갱신 완료',partial:'일부 갱신',stale:'이전 자료 표시',unavailable:'수집 지연'};
function sourcesPage() {
  return panel('소식 출처', `<p class="source-note">매일 오전 7시 23분(한국시간) 갱신 예정${feed ? ' · 마지막 갱신 '+dateLabel(feed.updated)+' KST' : ''}</p>
    <div class="source-grid">${newsSources.map(([title,entries])=>`<section class="source-card"><h3>${esc(title)}</h3><ul>
      ${entries.map(([name,url,key])=>`<li>${external(url,esc(name))}<span class="pill${feed?.status?.[key]==='ok'?' official':''}">${esc(feedStatusLabels[feed?.status?.[key]] || '미확인')}</span></li>`).join('')}
    </ul></section>`).join('')}</div>`);
}
const independentViews = new Set(['history','chants','grounds','sources']);

function render() {
  if (!feed && !independentViews.has(view)) return;
  const pages = {all:()=>`<div class="stack"><div class="layout home-overview">${newsPanel(true)}${matchRail()}</div><div class="secondary-grid">${transferPanel(true)}${fanPanel(true)}</div>${standingsPanel()}${podcastPanel(true)}</div>`,
    fixtures, squad:squadPage, news:()=>newsPanel(false),transfers:()=>transferPanel(false),fans:()=>fanPanel(false),podcasts:()=>podcastPanel(false),history:historyPage,chants:chantsPage,grounds:groundsPage,sources:sourcesPage};
  $('content').innerHTML = pages[view]();
}
function navigate(next) {
  if (!views.includes(next)) return;
  view = next;
  document.body.classList.toggle('home-view', next === 'all');
  $('dispatch').hidden = next !== 'all';
  for (const button of document.querySelectorAll('[data-view]')) {
    if (button.dataset.view === next) button.setAttribute('aria-current','page');
    else button.removeAttribute('aria-current');
  }
  render();
}
document.addEventListener('click', event => {
  const tab = event.target.closest('[data-view],[data-go]');
  if (tab) {
    navigate(tab.dataset.view || tab.dataset.go);
    if (tab.dataset.go) document.querySelector('[aria-current=page]')?.focus();
    return;
  }
  const historyPoint = event.target.closest('[data-history-point]');
  if (historyPoint) {
    document.querySelector('.history-point[aria-pressed="true"]')?.setAttribute('aria-pressed','false');
    historyPoint.setAttribute('aria-pressed','true');
    $('history-detail').innerHTML = timelineDetail(historyPoints[Number(historyPoint.dataset.historyPoint)]);
    return;
  }
  const player = event.target.closest('[data-player]');
  if (player) { openPlayer(player); return; }
  const button = event.target.closest('[data-provider]');
  if (button) {
    provider = button.dataset.provider;
    render();
    document.querySelector(`[data-provider="${provider}"]`)?.focus();
    return;
  }
  const play = event.target.closest('[data-audio]');
  if (!play) return;
  const panel = play.closest('.pod-card');
  let audio = panel.querySelector('audio');
  if (!audio) {
    const url = href(play.dataset.audio);
    if (!url) return;
    audio = document.createElement('audio');
    audio.controls = true;
    audio.src = url;
    audio.preload = 'none';
    panel.querySelector('.player').append(audio);
    audio.addEventListener('error',()=>{ play.textContent='음원을 재생할 수 없어요'; play.disabled=true; });
  }
  for (const other of document.querySelectorAll('audio')) if (other !== audio) other.pause();
  audio.play().catch(()=>{});
});
fetch('./feed.json',{cache:'no-store'}).then(result=>{
  if (!result.ok) throw new Error('Feed could not be loaded');
  return result.json();
}).then(data=>{
  feed = data;
  const partial = Object.values(data.status || {}).some(status => status !== 'ok');
  $('update-time').textContent = '갱신 '+dateLabel(data.updated)+' KST'+(partial?' · 일부 출처 확인 지연':'');
  render();
}).catch(()=>{
  $('update-time').textContent = '소식을 불러오지 못했어요';
  if (!independentViews.has(view)) $('content').innerHTML = '<p class="empty">잠시 후 다시 열어 주세요.</p>';
});
