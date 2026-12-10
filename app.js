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
const views = ['all','fixtures','squad','news','transfers','fans','podcasts'];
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
  const original = esc(item[field]);
  const translated = esc(item.ko?.[field]);
  return translated && translated !== original
    ? `<span class="feed-english" lang="en">${original}</span><span class="feed-korean" lang="ko">${translated}</span>`
    : `<span lang="en">${original}</span>`;
}
const languageButton = $('feed-language');
function setFeedLanguage(korean) {
  $('content').classList.toggle('show-english', !korean);
  languageButton.setAttribute('aria-pressed', String(korean));
  languageButton.textContent = korean ? '한국어' : '원문';
}
let preferredLanguage = 'ko';
try { preferredLanguage = localStorage.getItem('everton-feed-language') || 'ko'; } catch {}
setFeedLanguage(preferredLanguage === 'ko');
languageButton.addEventListener('click', () => {
  const korean = languageButton.getAttribute('aria-pressed') !== 'true';
  setFeedLanguage(korean);
  try { localStorage.setItem('everton-feed-language', korean ? 'ko' : 'en'); } catch {}
});

function article(item, transfer, showSummary = true) {
  const label = transfer && item.transfer ?
    `<span class="pill ${item.transfer === '공식 발표'?'official':item.transfer === '루머·관측'?'rumour':''}">${esc(item.transfer)}</span>` : '';
  return `<article class="feed-item"><div class="meta"><span>${esc(item.source)}</span><time datetime="${esc(item.date)}">${dateLabel(item.date, true)}</time>
    ${fresh(item)?'<span class="pill new">NEW</span>':''}${label}</div>
    <h3>${external(item.url,localized(item,'title'))}</h3>${showSummary && item.summary ? `<p>${localized(item,'summary')}</p>` : ''}</article>`;
}
function panel(title, body, next = '') {
  return `<section class="panel"><div class="panel-heading"><h2>${title}</h2>${next ? `<button type="button" data-go="${next}">더 보기</button>`:''}</div>${body}</section>`;
}
function articleList(items, max, transfer = false, compact = false, leadSummary = false) {
  return items.length ? items.slice(0,max).map((item,index)=>article(item,transfer,!compact || (leadSummary && index === 0))).join('') :
    '<p class="empty">현재 확인된 소식이 없어요.</p>';
}
function newsPanel(home) {
  const items = sorted(unique([...(provider !== 'media' || home ? source('official'):[]),
    ...(provider !== 'club' || home ? [...source('echo'),...source('bbc')]:[])]));
  const filters = home ? '' : '<div class="filters" aria-label="뉴스 출처">' +
    [['all','전체'],['club','구단 공식'],['media','현지 매체']].map(([key,label])=>`<button type="button" data-provider="${key}" aria-pressed="${provider===key}">${label}</button>`).join('')+'</div>';
  return panel('최신 뉴스',filters+articleList(items,home?6:35,false,home,true),home?'news':'');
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
    ${lead.summary ? `<p class="episode-summary">${localized(lead,'summary')}</p>` : ''}
    <div class="meta"><time datetime="${esc(lead.date)}">${dateLabel(lead.date,true)}</time><span>${esc(duration(lead.duration))}</span></div>
    <div class="pod-actions">${href(lead.audio)?`<button type="button" data-audio="${esc(href(lead.audio))}">바로 듣기</button>`:''}${external(pod.url,'Apple Podcasts')}</div>
    <div class="player"></div>
    ${more.length?`<details><summary>이전 에피소드</summary>${more.map(item=>`<p>${external(item.url,localized(item,'title'))}</p>${item.summary ? `<p class="episode-summary">${localized(item,'summary')}</p>` : ''}`).join('')}</details>`:''}</article>`;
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

function lineupPlayer(player) {
  const photo = href(player.photo);
  const portrait = photo && new URL(photo).hostname === 'images.gc.evertonfcservices.co.uk' ?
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
  const url = href(player.photo);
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
}, true);

function render() {
  if (!feed) return;
  const pages = {all:()=>`<div class="stack"><div class="layout home-overview">${newsPanel(true)}${matchRail()}</div><div class="secondary-grid">${transferPanel(true)}${fanPanel(true)}</div>${standingsPanel()}${podcastPanel(true)}</div>`,
    fixtures, squad:squadPage, news:()=>newsPanel(false),transfers:()=>transferPanel(false),fans:()=>fanPanel(false),podcasts:()=>podcastPanel(false)};
  $('content').innerHTML = pages[view]();
}
function navigate(next) {
  if (!views.includes(next)) return;
  view = next;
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
    audio.addEventListener('error',()=>{ play.textContent='Apple Podcasts에서 듣기'; play.disabled=true; });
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
  $('content').innerHTML = '<p class="empty">잠시 후 다시 열어 주세요.</p>';
});
