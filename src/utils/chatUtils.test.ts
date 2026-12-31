import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildLiveSearchQuery,
  cleanExactImagePrompt,
  cleanExactVideoPrompt,
  cleanLatexMathToUnicode,
  computeIndianNaqi,
  createNewSession,
  DEFAULT_MEDIA_NEGATIVE_PROMPT,
  deleteSessionById,
  deriveChatTitle,
  describeUsAqiCategory,
  describeWmoWeatherCode,
  detectAcademicStudyQuery,
  detectAnimatePhotoIntent,
  detectFactualKnowledgeQuery,
  detectImageEditIntent,
  detectImageIntent,
  detectLiveSearchIntent,
  detectRealTimeQuery,
  detectSpacePreferenceReply,
  detectVideoIntent,
  detectWeatherOrAqiQuery,
  extractGroundingSources,
  filterRelevantCricketItems,
  filterRelevantNewsItems,
  filterRelevantSources,
  formatCleanSourceTitle,
  formatFileSize,
  generateImageSeed,
  getHordeDimensionsForAspect,
  isTextCodeFile,
  mergeGroundingSources,
  parseCricinfoRssItems,
  parseGoogleNewsRssItems,
  parseSseBuffer,
  renameSessionById,
  resolveMediaAspectRatio,
  setSessionSpacePreference,
  stripMarkdownForSpeech,
  upsertMessageInSessions,
} from './chatUtils';

test('detectImageIntent respects toggle and explicit multilingual drawing keywords', () => {
  assert.equal(detectImageIntent('Explain quantum entanglement', false), false);
  assert.equal(detectImageIntent('Explain quantum entanglement', true), true);
  assert.equal(detectImageIntent('Generate a stunning futuristic AI image of Mars', false), true);
  assert.equal(detectImageIntent('Draw a neon cyberpunk vortex', false), true);
  assert.equal(detectImageIntent('Imagine a bioluminescent forest at midnight', false), true);
  assert.equal(detectImageIntent('ek futuristic neon city ka photo banao', false), true);
  assert.equal(detectImageIntent('ek sundar tasveer banao', false), true);
  assert.equal(detectImageIntent('Write a Python sort function', false), false);
  assert.equal(detectImageIntent('create a minimal logo for my startup', false), true);
  assert.equal(detectImageIntent('show me a photo of Taj Mahal', false), true);
  assert.equal(detectImageIntent('make an icon for a weather app', false), true);
  assert.equal(detectImageIntent('create a clean infographic for solar energy', false), true);
  assert.equal(detectImageIntent('Create a minimalist blue neon logo saying 5:25', false), true);
  assert.equal(detectImageIntent('generate a golden luxury watch photo', false), true);
  assert.equal(detectImageIntent('create a React component for photo gallery', false), false);
  assert.equal(detectImageIntent('create a img', false), true);
  assert.equal(detectImageIntent('create a img of sunset', false), true);
  assert.equal(detectImageIntent('make a photo', false), true);
  assert.equal(detectImageIntent('gen img of a wolf', false), true);
  assert.equal(detectImageIntent('how to make a logo in Canva?', false), false);
  assert.equal(detectImageIntent('create a img of dhoni', false), true);
  assert.equal(detectImageIntent('crete a img of dhoni', false), true);
  assert.equal(detectImageIntent('genrate a photo of dhoni', false), true);
  assert.equal(detectImageIntent('hey vortex draw dhoni', false), true);
  assert.equal(detectImageIntent('dhoni photo', false), true);
  assert.equal(detectImageIntent('dhoni pic', false), true);
  assert.equal(detectImageIntent('make a dp of dhoni', false), true);
  assert.equal(detectImageIntent('make a cartoon of dhoni', false), true);
  assert.equal(detectImageIntent('create a painting of sunset', false), true);
  assert.equal(detectImageIntent('what is an image format?', false), false);
  assert.equal(detectImageIntent('this photo', false), false);
  assert.equal(detectImageIntent('solve question 4 from this photo', false), false);
});

test('detectVideoIntent detects video generation requests without hijacking explanatory queries', () => {
  assert.equal(detectVideoIntent('Explain how video compression works', false), false);
  assert.equal(detectVideoIntent('What is a video codec?', false), false);
  assert.equal(detectVideoIntent('How to make a video in CapCut?', false), false);
  assert.equal(detectVideoIntent('Explain black holes', true), true);
  assert.equal(detectVideoIntent('generate a video of a neon cyber astronaut flying through Saturn rings', false), true);
  assert.equal(detectVideoIntent('create a video about climate change', false), true);
  assert.equal(detectVideoIntent('create a 4k realistic video of rain', false), true);
  assert.equal(detectVideoIntent('make a 10 second animation of a rocket launching', false), true);
  assert.equal(detectVideoIntent('make a short clip of glowing ocean waves', false), true);
  assert.equal(detectVideoIntent('animate a cyber samurai walking in neon rain', false), true);
  assert.equal(detectVideoIntent('show me a video of fireworks over Mumbai', false), true);
  assert.equal(detectVideoIntent('make a glowing red video of fireworks', false), true);
  assert.equal(detectVideoIntent('build a video player app', false), false);
  assert.equal(detectVideoIntent('make a vedio of rain', false), true);
  assert.equal(detectVideoIntent('make a clip', false), true);
  assert.equal(detectVideoIntent('ek space adventure video banao', false), true);
  assert.equal(detectVideoIntent('create a video of a cyberpunk dragon flying over Tokyo', false), true);
  assert.equal(detectVideoIntent('make a 3D animation of solar eclipse', false), true);
  assert.equal(detectVideoIntent('animate this photo', false), true);
  assert.equal(detectAnimatePhotoIntent('animate this photo', true), true);
  assert.equal(detectAnimatePhotoIntent('animate this photo', false), false);
  assert.equal(detectAnimatePhotoIntent('explain this photo', true), false);
  assert.equal(
    cleanExactVideoPrompt('Generate a video of a cyber astronaut flying through Saturn rings'),
    'a cyber astronaut flying through Saturn rings',
  );
  assert.equal(
    cleanExactVideoPrompt('create a video of a cyberpunk dragon flying over Tokyo'),
    'a cyberpunk dragon flying over Tokyo',
  );
  assert.equal(
    cleanExactVideoPrompt('make a 3D animation of solar eclipse'),
    'solar eclipse',
  );
});

test('detectImageEditIntent detects photo modifications while keeping Vision Q&A normal', () => {
  // Without an attached image -> always false
  assert.equal(detectImageEditIntent('change background to snow', false, true), false);

  // Positive edit prompts with image attached
  assert.equal(detectImageEditIntent('change background to snow', true, false), true);
  assert.equal(detectImageEditIntent('make it cyberpunk', true, false), true);
  assert.equal(detectImageEditIntent('add sunglasses', true, false), true);
  assert.equal(detectImageEditIntent('remove the crowd in background', true, false), true);
  assert.equal(detectImageEditIntent('Turn this portrait into studio ghibli anime style', true, false), true);
  assert.equal(detectImageEditIntent('background badal ke mountain snow laga do', true, false), true);
  assert.equal(detectImageEditIntent('create a img of dhoni wearing this jersey', true, false), true);
  assert.equal(detectImageEditIntent('edit this pic', true, false), true);
  assert.equal(detectImageEditIntent('anything when studio toggle is ON', true, true), true);

  // Negative normal Vision Q&A prompts with image attached -> false
  assert.equal(detectImageEditIntent('Explain this diagram clearly', true, false), false);
  assert.equal(detectImageEditIntent('Summarize the notes on this page', true, false), false);
  assert.equal(detectImageEditIntent('Solve question 4 from this photo', true, false), false);
  assert.equal(detectImageEditIntent('What changes do you see in this chart?', true, false), false);
});

test('cleanExactImagePrompt strips filler verbs while preserving exact user subjects intact', () => {
  assert.equal(
    cleanExactImagePrompt('Generate an image of a golden retriever wearing sunglasses on a beach'),
    'a golden retriever wearing sunglasses on a beach',
  );
  assert.equal(
    cleanExactImagePrompt('Please draw a futuristic cyberpunk city at night'),
    'a futuristic cyberpunk city at night',
  );
  assert.equal(
    cleanExactImagePrompt('Create a minimalist space logo for Vortex'),
    'a minimalist space logo for Vortex',
  );
  assert.equal(
    cleanExactImagePrompt('ek sundar sher ki tasveer banao'),
    'ek sundar sher ki tasveer banao',
  );
});

test('generateImageSeed produces non-repeating bounded numeric seeds', () => {
  const seed1 = generateImageSeed();
  const seed2 = generateImageSeed(seed1);
  assert.notEqual(seed1, seed2);
  assert.ok(seed1 >= 0 && seed1 <= 2147483647);
  assert.ok(seed2 >= 0 && seed2 <= 2147483647);
});

test('deriveChatTitle normalizes whitespace and truncates cleanly', () => {
  assert.equal(deriveChatTitle('   '), 'New Vortex Chat');
  assert.equal(deriveChatTitle('Hello\n   Vortex'), 'Hello Vortex');
  const long = 'Explain how transformers and attention mechanisms process multimodal tokens at scale';
  const title = deriveChatTitle(long, 30);
  assert.equal(title.length <= 30, true);
  assert.equal(title.endsWith('…'), true);
});

test('extractGroundingSources deduplicates URIs and formats fallback hostnames', () => {
  const sources = extractGroundingSources([
    { web: { uri: 'https://www.example.com/news', title: 'Example News' } },
    { web: { uri: 'https://www.example.com/news', title: 'Duplicate' } },
    { web: { uri: 'https://teamvortex.dev/schedule' } },
    { web: {} },
  ]);
  assert.equal(sources.length, 2);
  assert.deepEqual(sources[0], { uri: 'https://www.example.com/news', title: 'Example News' });
  assert.deepEqual(sources[1], { uri: 'https://teamvortex.dev/schedule', title: 'teamvortex.dev' });
});

test('mergeGroundingSources avoids duplicates across chunks', () => {
  const merged = mergeGroundingSources(
    [{ uri: 'https://a.com', title: 'A' }],
    [
      { uri: 'https://a.com', title: 'A2' },
      { uri: 'https://b.com', title: 'B' },
    ],
  );
  assert.equal(merged.length, 2);
  assert.equal(merged[1].uri, 'https://b.com');
});

test('parseSseBuffer handles partial lines and multiple SSE data frames', () => {
  const part1 = 'data: {"type":"delta","text":"Hello "}\n\ndata: {"type":"del';
  const first = parseSseBuffer(part1, '');
  assert.equal(first.events.length, 1);
  assert.deepEqual(first.events[0], { type: 'delta', text: 'Hello ' });

  const part2 = 'ta","text":"Vortex"}\n\ndata: {"type":"done"}\n\n';
  const second = parseSseBuffer(part2, first.remainder);
  assert.equal(second.events.length, 2);
  assert.deepEqual(second.events[0], { type: 'delta', text: 'Vortex' });
  assert.deepEqual(second.events[1], { type: 'done' });
  assert.equal(second.remainder, '');
});

test('session lifecycle helpers create, update title on first user message, rename, and delete', () => {
  const initial = [createNewSession('s1', 'New Vortex Chat', 100)];
  const withUserMsg = upsertMessageInSessions(
    initial,
    's1',
    {
      id: 'm1',
      role: 'user',
      content: 'Explain black holes simply',
      createdAt: 101,
    },
    101,
  );
  assert.equal(withUserMsg[0].title, 'Explain black holes simply');
  assert.equal(withUserMsg[0].messages.length, 1);

  const renamed = renameSessionById(withUserMsg, 's1', 'Astrophysics Notes');
  assert.equal(renamed[0].title, 'Astrophysics Notes');

  const deleted = deleteSessionById(renamed, 's1');
  assert.equal(deleted.length, 0);
});

test('file helpers classify text/code files and format byte sizes', () => {
  assert.equal(isTextCodeFile('main.tsx', ''), true);
  assert.equal(isTextCodeFile('data.json', 'application/json'), true);
  assert.equal(isTextCodeFile('photo.png', 'image/png'), false);
  assert.equal(formatFileSize(512), '512 B');
  assert.equal(formatFileSize(2048), '2.0 KB');
  assert.equal(formatFileSize(1572864), '1.5 MB');
});

test('stripMarkdownForSpeech cleans code fences and markdown syntax', () => {
  const cleaned = stripMarkdownForSpeech(
    '## Heading\nUse **bold** and `inline`.\n```ts\nconst x = 1;\n```\n[Link](https://x.com)',
  );
  assert.equal(cleaned.includes('```'), false);
  assert.equal(cleaned.includes('Heading'), true);
  assert.equal(cleaned.includes('Code snippet omitted.'), true);
  assert.equal(cleaned.includes('Link'), true);
});

test('detectSpacePreferenceReply recognizes English and Hinglish yes/no choices without false positives', () => {
  assert.equal(detectSpacePreferenceReply('yes'), 'keep');
  assert.equal(detectSpacePreferenceReply('Haan!'), 'keep');
  assert.equal(detectSpacePreferenceReply('Keep it.'), 'keep');
  assert.equal(detectSpacePreferenceReply('no'), 'clean');
  assert.equal(detectSpacePreferenceReply('Nahi'), 'clean');
  assert.equal(detectSpacePreferenceReply('off'), 'clean');
  assert.equal(detectSpacePreferenceReply('Clean Dark Mode'), 'clean');
  assert.equal(detectSpacePreferenceReply('Yes, explain black holes next'), null);
  assert.equal(detectSpacePreferenceReply('No, tell me about Mars instead'), null);
});

test('setSessionSpacePreference updates only the targeted session', () => {
  const sessions = [
    createNewSession('s1', 'First', 100),
    createNewSession('s2', 'Second', 200),
  ];
  assert.equal(sessions[0].spacePreference, 'undecided');
  const updated = setSessionSpacePreference(sessions, 's1', 'clean');
  assert.equal(updated[0].spacePreference, 'clean');
  assert.equal(updated[1].spacePreference, 'undecided');
});

test('detectLiveSearchIntent enforces live grounding when toggle is ON or when query is time-sensitive', () => {
  assert.equal(detectLiveSearchIntent('Explain recursion', true), true);
  assert.equal(detectLiveSearchIntent('Explain recursion', false), false);
  assert.equal(detectLiveSearchIntent('Write a Python sort function', false), false);

  assert.equal(detectLiveSearchIntent('What is the current AQI in Delhi right now?', false), true);
  assert.equal(detectLiveSearchIntent('Mumbai weather forecast today', false), true);
  assert.equal(detectLiveSearchIntent('What is today’s date?', false), true);
  assert.equal(detectLiveSearchIntent('Latest breaking news headlines', false), true);
  assert.equal(detectLiveSearchIntent('IPL live match score', false), true);
  assert.equal(detectLiveSearchIntent('Bitcoin price and Nifty 50 today', false), true);
  assert.equal(detectLiveSearchIntent('Who is the current Prime Minister of India?', false), true);
  assert.equal(detectLiveSearchIntent('JEE Main 2026 exam date', false), true);
  assert.equal(detectLiveSearchIntent('Aaj ki news aur mausam batao', false), true);
});

test('detectWeatherOrAqiQuery identifies AQI/weather intent and extracts city cleanly', () => {
  assert.deepEqual(detectWeatherOrAqiQuery('What is the current AQI and weather in Delhi right now?'), {
    isWeatherOrAqi: true,
    wantsAqi: true,
    wantsWeather: true,
    city: 'Delhi',
  });
  assert.deepEqual(detectWeatherOrAqiQuery('Mumbai AQI today'), {
    isWeatherOrAqi: true,
    wantsAqi: true,
    wantsWeather: false,
    city: 'Mumbai',
  });
  assert.deepEqual(detectWeatherOrAqiQuery('aaj Bengaluru ka mausam aur AQI kya hai'), {
    isWeatherOrAqi: true,
    wantsAqi: true,
    wantsWeather: true,
    city: 'Bengaluru',
  });
  assert.deepEqual(detectWeatherOrAqiQuery('weather forecast for New York'), {
    isWeatherOrAqi: true,
    wantsAqi: false,
    wantsWeather: true,
    city: 'New York',
  });
  assert.deepEqual(detectWeatherOrAqiQuery('Explain photosynthesis'), {
    isWeatherOrAqi: false,
    wantsAqi: false,
    wantsWeather: false,
    city: null,
  });
});

test('describeUsAqiCategory and describeWmoWeatherCode map numeric telemetry accurately', () => {
  assert.equal(describeUsAqiCategory(32), 'Good');
  assert.equal(describeUsAqiCategory(85), 'Moderate');
  assert.equal(describeUsAqiCategory(135), 'Unhealthy for Sensitive Groups');
  assert.equal(describeUsAqiCategory(180), 'Unhealthy');
  assert.equal(describeUsAqiCategory(240), 'Very Unhealthy');
  assert.equal(describeUsAqiCategory(350), 'Hazardous');
  assert.equal(describeWmoWeatherCode(0), 'Clear sky');
  assert.equal(describeWmoWeatherCode(45), 'Foggy');
  assert.equal(describeWmoWeatherCode(63), 'Rain');
  assert.equal(describeWmoWeatherCode(95), 'Thunderstorm');
});

test('parseSseBuffer parses status frames alongside deltas and sources', () => {
  const chunk =
    'data: {"type":"status","text":"🌐 Searching live web for latest verified info..."}\n\n' +
    'data: {"type":"delta","text":"Verified update"}\n\n';
  const parsed = parseSseBuffer(chunk, '');
  assert.equal(parsed.events.length, 2);
  assert.deepEqual(parsed.events[0], {
    type: 'status',
    text: '🌐 Searching live web for latest verified info...',
  });
  assert.deepEqual(parsed.events[1], {
    type: 'delta',
    text: 'Verified update',
  });
});

test('parseGoogleNewsRssItems extracts, decodes, and sorts newest items first', () => {
  const sampleXml = `
    <rss><channel>
      <item>
        <title>Older update &amp; forecast</title>
        <link>https://news.google.com/rss/articles/old</link>
        <pubDate>Tue, 08 Dec 2026 02:00:00 GMT</pubDate>
        <source url="https://old.example.com">Old Source</source>
      </item>
      <item>
        <title>Delhi&#39;s AQI reaches 345 today - Business Standard</title>
        <link>https://news.google.com/rss/articles/new</link>
        <pubDate>Fri, 11 Dec 2026 10:00:00 GMT</pubDate>
        <source url="https://www.business-standard.com">Business Standard</source>
      </item>
    </channel></rss>
  `;
  const parsed = parseGoogleNewsRssItems(sampleXml, 5);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].publisher, 'Business Standard');
  assert.equal(parsed[0].title, "Delhi's AQI reaches 345 today - Business Standard");
  assert.equal(parsed[1].title, 'Older update & forecast');
});

test('buildLiveSearchQuery strips conversational filler while preserving search keywords', () => {
  assert.equal(
    buildLiveSearchQuery('What is the current AQI and weather in Delhi right now?'),
    'current AQI and weather in Delhi',
  );
  assert.equal(buildLiveSearchQuery('Who is the Prime Minister of India?'), 'Prime Minister of India');
});

test('computeIndianNaqi calculates accurate CPCB Indian NAQI scale from pollutant concentrations', () => {
  assert.deepEqual(computeIndianNaqi({ pm25: 159.7, pm10: 172.3, no2: 88.6, o3: 66 }), {
    aqi: 331,
    category: 'Very Poor',
  });
  assert.deepEqual(computeIndianNaqi({ pm25: 24, pm10: 40 }), {
    aqi: 40,
    category: 'Good',
  });
  assert.deepEqual(computeIndianNaqi({ pm25: 310 }), {
    aqi: 447,
    category: 'Severe',
  });
  assert.equal(computeIndianNaqi({}), null);
});

test('parseSseBuffer parses verification events cleanly', () => {
  const parsed = parseSseBuffer(
    'data: {"type":"verification","groundingMode":"google_search"}\n\ndata: {"type":"done"}\n\n',
    '',
  );
  assert.equal(parsed.events.length, 2);
  assert.deepEqual(parsed.events[0], {
    type: 'verification',
    groundingMode: 'google_search',
  });
});

test('detectRealTimeQuery distinguishes general vocab/coding from live time-sensitive queries', () => {
  assert.equal(detectRealTimeQuery('What does serendipity mean?'), false);
  assert.equal(detectRealTimeQuery('Define ephemeral'), false);
  assert.equal(detectRealTimeQuery('Write a Python binary search function'), false);
  assert.equal(detectRealTimeQuery('Explain how photosynthesis works'), false);

  assert.equal(detectRealTimeQuery('What is the current AQI in Delhi right now?'), true);
  assert.equal(detectRealTimeQuery('Today top news headlines'), true);
  assert.equal(detectRealTimeQuery('Bitcoin price today'), true);
  assert.equal(detectRealTimeQuery('IPL live match score'), true);
});

test('filterRelevantSources blocks non-realtime sources, drops unrelated news, and caps to max 2 links', () => {
  const mixedSources = [
    { uri: 'https://news.google.com/rss/articles/unrelated1', title: 'Celebrity wedding rumor today' },
    { uri: 'https://open-meteo.com/', title: 'Open-Meteo Live (Delhi, India)' },
    { uri: 'https://www.aqi.in/dashboard/india/delhi', title: 'Delhi AQI Real-time — AQI.in' },
    { uri: 'https://www.iqair.com/india/delhi', title: 'Delhi Air Quality IQAir' },
  ];

  // Vocabulary/general query -> empty array
  assert.deepEqual(
    filterRelevantSources('What does ephemeral mean?', mixedSources, false, 2),
    [],
  );

  // Real-time AQI query -> drops unrelated celebrity news and caps to 2 AQI/weather sources
  const aqiFiltered = filterRelevantSources('Delhi AQI right now', mixedSources, true, 2);
  assert.equal(aqiFiltered.length, 2);
  assert.equal(
    aqiFiltered.some((s) => s.title.includes('Celebrity')),
    false,
  );
});

test('filterRelevantNewsItems drops off-topic headlines on specific queries', () => {
  const items = [
    {
      title: 'India vs Australia Test Match Live Score Day 3',
      link: 'https://news.google.com/rss/articles/1',
      pubDate: '',
      publisher: 'ESPN',
      timestampMs: 200,
    },
    {
      title: 'New smartphone launch announced in Europe',
      link: 'https://news.google.com/rss/articles/2',
      pubDate: '',
      publisher: 'TechWire',
      timestampMs: 100,
    },
  ];
  const filtered = filterRelevantNewsItems('India vs Australia cricket score', items);
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].publisher, 'ESPN');
});

test('cricket detection, Cricinfo RSS parser, source formatter, and default 1-source cap work cleanly', () => {
  assert.equal(detectRealTimeQuery('IND vs AUS live cricket score today'), true);
  assert.equal(detectRealTimeQuery('Aaj ka cricket match ka score kya hai'), true);

  const sampleCricinfoXml = `
    <rss><channel>
      <item>
        <title>West Indies Women 241/9 v Pakistan Women 244/5 *</title>
        <link>http://www.cricinfo.com/ci/engine/match/1564611.html</link>
      </item>
      <item>
        <title>India 312/4 v Australia 198/6 *</title>
        <link>http://www.cricinfo.com/ci/engine/match/999999.html</link>
      </item>
    </channel></rss>
  `;
  const parsed = parseCricinfoRssItems(sampleCricinfoXml, 10);
  assert.equal(parsed.length, 2);
  const matched = filterRelevantCricketItems('IND vs AUS live score', parsed);
  assert.equal(matched[0].title.includes('India 312/4'), true);

  const singleCap = filterRelevantSources(
    'IND vs AUS cricket live score',
    [
      { uri: 'https://news.google.com/rss/articles/other', title: 'Random Update' },
      { uri: 'http://www.cricinfo.com/ci/engine/match/999999.html', title: 'India 312/4' },
    ],
    true,
  );
  assert.equal(singleCap.length, 1);
  assert.equal(
    formatCleanSourceTitle(singleCap[0].title, singleCap[0].uri),
    'ESPNcricinfo',
  );

  // Clean LaTeX formulas into crisp Unicode while leaving currency and code blocks untouched
  const cleaned = cleanLatexMathToUnicode(
    'Formula: $$I = \\frac{V}{R_s}$$ with $R_1 = 5\\,\\Omega$, $\\rho$, price $500.\n```ts\nconst x = "$a_1$";\n```',
  );
  assert.equal(cleaned.includes('I = V / Rₛ'), true);
  assert.equal(cleaned.includes('R₁ = 5 Ω'), true);
  assert.equal(cleaned.includes('ρ'), true);
  assert.equal(cleaned.includes('$500'), true);
  assert.equal(cleaned.includes('"$a_1$"'), true);
});

test('detectAcademicStudyQuery detects NCERT/Board, formula, historical date, and chapter study questions cleanly', () => {
  assert.equal(detectAcademicStudyQuery('Class 10 SST Chapter 1 notes'), true);
  assert.equal(detectAcademicStudyQuery('Explain Class 9 Physics Motion CBSE'), true);
  assert.equal(detectAcademicStudyQuery("What is the formula for Ohm's Law and SI unit of resistance?"), true);
  assert.equal(detectAcademicStudyQuery('When did the French Revolution start?'), true);
  assert.equal(detectAcademicStudyQuery('Calculate work done when F = 10 N and d = 5 m'), true);
  assert.equal(detectAcademicStudyQuery('Hello, how are you?'), false);
  assert.equal(detectAcademicStudyQuery(''), false);
});

test('detectFactualKnowledgeQuery activates grounding for GK, cinema, science, and history while skipping greetings', () => {
  assert.equal(detectFactualKnowledgeQuery('Who directed Inception?'), true);
  assert.equal(detectFactualKnowledgeQuery('What is the capital of Australia?'), true);
  assert.equal(detectFactualKnowledgeQuery('ISRO Chandrayaan mission details batao'), true);
  assert.equal(detectFactualKnowledgeQuery('Hi'), false);
  assert.equal(detectFactualKnowledgeQuery('Good morning!'), false);
  assert.equal(detectFactualKnowledgeQuery('Thanks'), false);
});

test('resolveMediaAspectRatio, dimensions, and negative prompt lock 16:9 and 9:16 cleanly', () => {
  assert.equal(
    DEFAULT_MEDIA_NEGATIVE_PROMPT,
    'blurry, distorted, flickering, low quality, deformed, watermark, shaky',
  );
  assert.equal(resolveMediaAspectRatio('A cinematic mountain drone shot', '16:9'), '16:9');
  assert.equal(resolveMediaAspectRatio('Vertical 9:16 reels clip of neon Tokyo rain', '16:9'), '9:16');
  assert.equal(resolveMediaAspectRatio('Create a widescreen 16:9 cyberpunk wallpaper', '1:1'), '16:9');
  assert.equal(resolveMediaAspectRatio('Square minimalist logo', '16:9'), '1:1');

  assert.deepEqual(getHordeDimensionsForAspect('16:9'), { width: 640, height: 384 });
  assert.deepEqual(getHordeDimensionsForAspect('9:16'), { width: 384, height: 640 });
});

