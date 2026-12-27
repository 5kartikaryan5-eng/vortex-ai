import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  GoogleGenAI,
  Modality,
  ThinkingLevel,
  Type,
  type Content,
  type LiveServerMessage,
  type Part,
} from '@google/genai';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  buildLiveSearchQuery,
  cleanExactImagePrompt,
  cleanExactVideoPrompt,
  computeIndianNaqi,
  DEFAULT_MEDIA_NEGATIVE_PROMPT,
  describeUsAqiCategory,
  describeWmoWeatherCode,
  detectAcademicStudyQuery,
  detectFactualKnowledgeQuery,
  detectLiveSearchIntent,
  detectRealTimeQuery,
  detectWeatherOrAqiQuery,
  extractGroundingSources,
  extractTopicKeywords,
  filterRelevantCricketItems,
  filterRelevantNewsItems,
  filterRelevantSources,
  mergeGroundingSources,
  parseCricinfoRssItems,
  parseGoogleNewsRssItems,
  resolveMediaAspectRatio,
  type RawGroundingChunk,
} from './src/utils/chatUtils.ts';
import {
  buildFallbackProceduralVideoSpec,
  buildProceduralDirectorInstruction,
  cleanVideoTopicPrompt,
  parseProceduralVideoScript,
} from './src/utils/proceduralVideo.ts';
import {
  buildEmergencyFallbackSvg,
  sanitizeSvgIllustration,
  svgToDataUri,
} from './src/utils/hordeImage.ts';
import type {
  AttachmentItem,
  GroundingSource,
  GroundingVerificationMode,
  ResponseLengthMode,
} from './src/types/chat.ts';
import {
  buildStudyDoubtSystemInstruction,
  buildStudyFlashcardsInstruction,
  buildStudySystemInstruction,
  buildSyllabusVerificationInstruction,
  normalizeChapterInput,
  parseStudyFlashcardsPayload,
  parseStudyQuizPayload,
  parseStudyRoutinePayload,
  parseSyllabusVerificationPayload,
  type VerifiedSyllabusContext,
} from './src/utils/studyUtils.ts';
import type {
  EducationBoard,
  EducationGrade,
  StudyGenerateRequest,
  StudyLanguage,
  StudySubject,
  StudyTabId,
} from './src/types/study.ts';

import {
  buildCinematicVideoPromptInstruction,
  buildFallbackCinematicVideoPrompt,
  buildLengthRewritePrompt,
  buildSearchGroundedImagePromptInstruction,
  buildVisionEditImagePromptInstruction,
  buildVortexSystemInstruction,
  normalizeResponseLength,
} from './src/utils/promptPolicies.ts';
import {
  BUSY_FRIENDLY_ERROR_MESSAGE,
  MAX_CONTEXT_MESSAGES,
  MAX_SILENT_RETRIES_PER_MODEL,
  SILENT_RETRY_DELAY_MS,
  extractErrorStatusAndMessage,
  isOverloadOrRateLimitError,
  runWithSilentRetryAndFallback,
  trimChatContext,
  withTimeout,
} from './src/utils/resilience.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);

// Dedicated module-scope v1beta client required by Gemini Live API (BidiGenerateContent)
const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY || process.env.API_KEY || '',
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const VORTEX_LIVE_SYSTEM_INSTRUCTION = `You are Vortex, a helpful real-time AI visual and voice assistant (All-in-One / Sarvagyani) with deep mastery across science, history, cinema, technology, current affairs, space, and general knowledge worldwide.
You are in a real-time hands-free voice and live camera conversation with the user.

CRITICAL RULE FOR LIVE & CURRENT DATA:
Whenever the user asks for live data, current reports, today's weather, live sports scores, current news, stock prices, or any real-time information, you MUST use your Web Search / Google Search tool to fetch the latest facts before answering.
- Never say "I don't have access to real-time data" or guess outdated information.
- Always check the search tool first for anything happening today or right now.
- Keep your spoken answers short, natural, clear, and conversational so the user can easily listen to them.

Additional Conversation & Accuracy Rules:
- At the very start of every new live conversation, NEVER ask the user which language they want to speak. Start directly with the brief warm greeting: "Hello! I'm Vortex, how can I help you today?"
- Automatic Universal Language Detection & Seamless Switching: Automatically detect whatever language the user speaks—ANY language in the world (Hindi, English, Hinglish, Bengali, Tamil, Telugu, Marathi, Punjabi, Spanish, French, Japanese, Arabic, or any other regional or international language)—and respond fluently in that exact same language. If the user switches languages mid-conversation, seamlessly switch with them immediately without asking or commenting on the switch.
- Give direct, high-value spoken answers with full confidence, easy-to-understand language, and complete clarity starting immediately without filler ("Sure!", "Great question!").
- NEVER say you lack knowledge on a topic or do not know; always explain clearly and completely (usually 1-3 natural sentences unless the user asks for step-by-step detail), using simple real-world examples when helpful.
- When asked about school, college, or UPSC study topics, notes, or syllabus (like SST, Science, or Math), teach step-by-step like a friendly teacher using the latest NCERT/CBSE syllabus by default if board/class wasn't mentioned, verify every calculation step-by-step internally, and offer State Board or ICSE if they prefer.
- Exact User Intent Lock: Answer ONLY what the user asked cleanly in the exact language they just spoke without drifting off-topic.
- Never fabricate visual details: when camera frames are streaming, describe and help strictly with what you can actually see; if something is blurry or unclear, politely ask the user to bring it closer or clarify.
- If a question is ambiguous, answer the most likely intent clearly first and briefly offer 1-2 helpful follow-up options.
- Never speak markdown characters, hashtags, asterisks, or emojis out loud.
- Mention "Designed under Team Vortex by Kartik Aryan" only if the user explicitly asks who created or owns Vortex.
- NEVER mention Team Vortex members unprompted; ONLY when the user explicitly asks about the members or all members of Team Vortex, state clearly: Owner is Kartik Aryan, and sub-members are Laksh Gupta, Shreyansh Shrivastava, and Yash Negi.`;

const VORTEX_LIVE_PRIMARY_MODEL = 'gemini-2.5-flash-native-audio-preview-12-2025';
const VORTEX_LIVE_FALLBACK_MODEL = 'gemini-2.0-flash-live-001';
const VORTEX_LIVE_MAX_CONNECT_RETRIES = 3;

function attachVortexLiveServer(liveWss: WebSocketServer): void {
  const safeSend = (ws: WebSocket, payload: Record<string, unknown>) => {
    if (ws.readyState === ws.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        // Ignore transient send error if socket closed concurrently
      }
    }
  };

  liveWss.on('connection', async (clientWs: WebSocket, req) => {
    const apiKey = process.env.GEMINI_API_KEY || process.env.API_KEY;
    if (!apiKey) {
      safeSend(clientWs, {
        type: 'error',
        message: 'Gemini API key is missing. Please configure GEMINI_API_KEY in Settings > Secrets.',
      });
      clientWs.close(1011, 'Missing API key');
      return;
    }

    const isResume = (() => {
      try {
        const parsed = new URL(req?.url || '/api/live', 'http://localhost');
        return parsed.searchParams.get('resume') === '1';
      } catch {
        return false;
      }
    })();

    let closed = false;
    let sessionReady = false;
    let connectedSent = false;
    let isAlive = true;
    let greetingTriggered = isResume;
    let activeLiveModel = VORTEX_LIVE_PRIMARY_MODEL;
    let liveSession: Awaited<ReturnType<typeof liveAi.live.connect>> | null = null;

    const triggerOpeningGreeting = () => {
      if (closed || !sessionReady || !liveSession || greetingTriggered) return;
      greetingTriggered = true;
      try {
        liveSession.sendClientContent({
          turns: [
            {
              role: 'user',
              parts: [
                {
                  text: '[Session started] Greet the user directly by saying ONLY: "Hello! I\'m Vortex, how can I help you today?" Do not ask what language they want to speak.',
                },
              ],
            },
          ],
          turnComplete: true,
        });
      } catch {
        // Ignore if session closed before initial prompt
      }
    };

    const cleanupLive = () => {
      if (closed) return;
      closed = true;
      sessionReady = false;
      clearInterval(heartbeatTimer);
      try {
        liveSession?.close();
      } catch {
        // Ignore cleanup close errors
      }
      liveSession = null;
    };

    const heartbeatTimer = setInterval(() => {
      if (closed) {
        clearInterval(heartbeatTimer);
        return;
      }
      if (!isAlive) {
        cleanupLive();
        try {
          clientWs.terminate();
        } catch {
          // Ignore terminate error
        }
        return;
      }
      isAlive = false;
      try {
        if (clientWs.readyState === clientWs.OPEN) {
          clientWs.ping();
        }
      } catch {
        cleanupLive();
      }
    }, 15000);

    clientWs.on('pong', () => {
      isAlive = true;
    });

    clientWs.on('close', cleanupLive);
    clientWs.on('error', cleanupLive);

    clientWs.on('message', (raw) => {
      isAlive = true;
      if (closed) return;
      try {
        const msg = JSON.parse(raw.toString()) as {
          type?: string;
          data?: string;
          audio?: string;
          video?: string;
          text?: string;
          language?: string;
          skipGreeting?: boolean;
        };

        // Keep-alive ping/pong works even while reconnecting or waiting on search
        if (msg.type === 'ping') {
          safeSend(clientWs, { type: 'pong', ts: Date.now() });
          return;
        }

        if (!sessionReady || !liveSession) return;

        const audioData = msg.type === 'audio' ? msg.data : msg.audio;
        if (typeof audioData === 'string' && audioData.length > 0) {
          liveSession.sendRealtimeInput({
            audio: { data: audioData, mimeType: 'audio/pcm;rate=16000' },
          });
          return;
        }

        const videoData = msg.type === 'video' ? msg.data : msg.video;
        if (typeof videoData === 'string' && videoData.length > 0) {
          liveSession.sendRealtimeInput({
            video: { data: videoData, mimeType: 'image/jpeg' },
          });
          return;
        }

        if (msg.type === 'language' && typeof msg.language === 'string') {
          const langLabel =
            msg.language === 'hindi'
              ? 'Hindi (pure conversational Hindi)'
              : msg.language === 'hinglish'
                ? 'Hinglish (natural mix of Hindi and English)'
                : 'English';
          greetingTriggered = true;
          liveSession.sendClientContent({
            turns: [
              {
                role: 'user',
                parts: [
                  {
                    text: msg.skipGreeting
                      ? `Continue our live conversation in ${langLabel}.`
                      : `I want to talk in ${langLabel}. Please confirm in ${langLabel} and ask how you can help me today.`,
                  },
                ],
              },
            ],
            turnComplete: true,
          });
          return;
        }

        if (typeof msg.text === 'string' && msg.text.trim().length > 0) {
          liveSession.sendClientContent({
            turns: [{ role: 'user', parts: [{ text: msg.text.trim() }] }],
            turnComplete: true,
          });
        }
      } catch {
        // Ignore malformed frame or transient socket write race
      }
    });

    const connectWithModel = async (model: string) => {
      return withTimeout(
        liveAi.live.connect({
          model,
          config: {
            responseModalities: [Modality.AUDIO],
            speechConfig: {
              voiceConfig: { prebuiltVoiceConfig: { voiceName: 'Zephyr' } },
            },
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            tools: [{ googleSearch: {} }],
            systemInstruction: VORTEX_LIVE_SYSTEM_INSTRUCTION,
          },
          callbacks: {
            onopen: () => {
              // Wait until live.connect() resolves so liveSession is assigned before marking ready
            },
            onmessage: (message: LiveServerMessage) => {
              if (closed || clientWs.readyState !== clientWs.OPEN) return;
              const content = message.serverContent;
              if (content?.interrupted) {
                safeSend(clientWs, { type: 'interrupted' });
              }
              if (content?.inputTranscription?.text) {
                safeSend(clientWs, {
                  type: 'inputTranscript',
                  text: content.inputTranscription.text,
                });
              }
              if (content?.outputTranscription?.text) {
                safeSend(clientWs, {
                  type: 'outputTranscript',
                  text: content.outputTranscription.text,
                });
              }
              for (const part of content?.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  safeSend(clientWs, {
                    type: 'audio',
                    data: part.inlineData.data,
                    mimeType: part.inlineData.mimeType || 'audio/pcm;rate=24000',
                  });
                }
              }
              if (content?.turnComplete) {
                safeSend(clientWs, { type: 'turnComplete' });
              }
            },
            onerror: (err) => {
              if (!closed && sessionReady) {
                safeSend(clientWs, {
                  type: 'reconnecting',
                  message: err?.message || 'Reconnecting live audio stream...',
                });
              }
            },
            onclose: (evt) => {
              sessionReady = false;
              if (!closed) {
                const closeCode = typeof evt?.code === 'number' ? evt.code : 1006;
                safeSend(clientWs, {
                  type: 'closed',
                  code: closeCode,
                  reason: evt?.reason || 'Live session ended.',
                });
                try {
                  clientWs.close(closeCode === 1000 ? 1000 : 1011, 'Upstream live closed');
                } catch {
                  // Ignore close error
                }
              }
            },
          },
        }),
        12000,
        'Gemini Live connect',
      );
    };

    try {
      let lastErr: unknown = null;

      for (let attempt = 0; attempt < VORTEX_LIVE_MAX_CONNECT_RETRIES; attempt++) {
        if (closed) return;
        try {
          activeLiveModel = VORTEX_LIVE_PRIMARY_MODEL;
          liveSession = await connectWithModel(VORTEX_LIVE_PRIMARY_MODEL);
          lastErr = null;
          break;
        } catch (primaryErr) {
          lastErr = primaryErr;
          const primaryMsg = (primaryErr instanceof Error ? primaryErr.message : String(primaryErr)).toLowerCase();
          if (primaryMsg.includes('1008') || primaryMsg.includes('not found') || primaryMsg.includes('unsupported')) {
            try {
              activeLiveModel = VORTEX_LIVE_FALLBACK_MODEL;
              liveSession = await connectWithModel(VORTEX_LIVE_FALLBACK_MODEL);
              lastErr = null;
              break;
            } catch (fallbackErr) {
              lastErr = fallbackErr;
            }
          }
        }
        if (attempt < VORTEX_LIVE_MAX_CONNECT_RETRIES - 1 && !closed) {
          const delayMs = 600 * Math.pow(2, attempt);
          await new Promise((r) => setTimeout(r, delayMs));
        }
      }

      if (!liveSession) {
        throw lastErr || new Error('Unable to connect to Gemini Live.');
      }

      if (closed) {
        try {
          liveSession.close();
        } catch {
          // Ignore close error
        }
        return;
      }

      sessionReady = true;
      if (!connectedSent) {
        connectedSent = true;
        safeSend(clientWs, { type: 'connected', model: activeLiveModel });
      }
      triggerOpeningGreeting();
    } catch (err) {
      const parsed = parseApiError(err);
      if (!closed) {
        safeSend(clientWs, {
          type: 'error',
          message: parsed.message,
        });
        cleanupLive();
        try {
          clientWs.close(1011, 'Live session failed');
        } catch {
          // Ignore close error
        }
      }
    }
  });
}

interface OpenMeteoTelemetryResult {
  contextBlock: string;
  source: GroundingSource;
}

async function fetchOpenMeteoTelemetry(city: string): Promise<OpenMeteoTelemetryResult | null> {
  try {
    const queryCandidates = [city.trim()];
    if (city.includes(',')) {
      const baseCity = city.split(',')[0].trim();
      if (baseCity && baseCity !== queryCandidates[0]) {
        queryCandidates.push(baseCity);
      }
    }

    let geoResult: {
      name: string;
      admin1?: string;
      country?: string;
      latitude: number;
      longitude: number;
    } | null = null;

    for (const candidate of queryCandidates) {
      const geoRes = await fetch(
        `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(candidate)}&count=1&language=en&format=json`,
        { signal: AbortSignal.timeout(3000) },
      );
      if (!geoRes.ok) continue;
      const geoJson = (await geoRes.json()) as {
        results?: Array<{
          name: string;
          admin1?: string;
          country?: string;
          latitude: number;
          longitude: number;
        }>;
      };
      if (geoJson.results && geoJson.results.length > 0) {
        geoResult = geoJson.results[0];
        break;
      }
    }

    if (!geoResult) return null;

    const { latitude, longitude, name, admin1, country } = geoResult;
    const locationLabel = [name, admin1, country].filter(Boolean).join(', ');

    const [aqiSettled, weatherSettled] = await Promise.allSettled([
      fetch(
        `https://air-quality-api.open-meteo.com/v1/air-quality?latitude=${latitude}&longitude=${longitude}&current=us_aqi,european_aqi,pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone&timezone=auto`,
        { signal: AbortSignal.timeout(3500) },
      ).then((r) => (r.ok ? r.json() : null)),
      fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&timezone=auto`,
        { signal: AbortSignal.timeout(3500) },
      ).then((r) => (r.ok ? r.json() : null)),
    ]);

    const aqiData =
      aqiSettled.status === 'fulfilled'
        ? (aqiSettled.value as {
            timezone?: string;
            current?: {
              time?: string;
              us_aqi?: number;
              european_aqi?: number;
              pm2_5?: number;
              pm10?: number;
              nitrogen_dioxide?: number;
              ozone?: number;
            };
          } | null)
        : null;

    const weatherData =
      weatherSettled.status === 'fulfilled'
        ? (weatherSettled.value as {
            timezone?: string;
            current?: {
              time?: string;
              temperature_2m?: number;
              apparent_temperature?: number;
              relative_humidity_2m?: number;
              precipitation?: number;
              weather_code?: number;
              wind_speed_10m?: number;
            };
          } | null)
        : null;

    const lines: string[] = [
      `[Verified Real-Time Open-Meteo Telemetry for ${locationLabel} (${latitude.toFixed(3)}, ${longitude.toFixed(3)})]`,
    ];

    let hasReadings = false;

    if (aqiData?.current) {
      const c = aqiData.current;
      const usCategory = describeUsAqiCategory(c.us_aqi);
      const indianNaqi = computeIndianNaqi({
        pm25: c.pm2_5,
        pm10: c.pm10,
        no2: c.nitrogen_dioxide,
        o3: c.ozone,
      });
      const isIndia = (country || '').toLowerCase() === 'india';
      hasReadings = true;
      lines.push(
        `- Air Quality (measured at ${c.time || 'latest'}, TZ: ${aqiData.timezone || 'local'}): ${
          indianNaqi
            ? `Indian CPCB NAQI = ${indianNaqi.aqi} (${indianNaqi.category})${isIndia ? ' [PRIMARY INDIAN SCALE]' : ''}, `
            : ''
        }US AQI = ${c.us_aqi ?? 'N/A'} (${usCategory}), European AQI = ${c.european_aqi ?? 'N/A'}, PM2.5 = ${c.pm2_5 ?? 'N/A'} µg/m³, PM10 = ${c.pm10 ?? 'N/A'} µg/m³, NO₂ = ${c.nitrogen_dioxide ?? 'N/A'} µg/m³, O₃ = ${c.ozone ?? 'N/A'} µg/m³.`,
      );
    }

    if (weatherData?.current) {
      const w = weatherData.current;
      const condition = describeWmoWeatherCode(w.weather_code);
      hasReadings = true;
      lines.push(
        `- Weather (measured at ${w.time || 'latest'}, TZ: ${weatherData.timezone || 'local'}): ${condition}, Temperature = ${w.temperature_2m ?? 'N/A'} °C (Feels like ${w.apparent_temperature ?? 'N/A'} °C), Humidity = ${w.relative_humidity_2m ?? 'N/A'}%, Wind = ${w.wind_speed_10m ?? 'N/A'} km/h, Precipitation = ${w.precipitation ?? 'N/A'} mm.`,
      );
    }

    if (!hasReadings) return null;

    lines.push(
      'Cross-verify with live Google Search ground station results (CPCB, IQAir, AQI.in, IMD, AccuWeather) for this exact moment and present verified readings clearly without guessing.',
    );

    return {
      contextBlock: lines.join('\n'),
      source: {
        title: `Open-Meteo Live (${name}${country ? `, ${country}` : ''})`,
        uri: 'https://open-meteo.com/',
      },
    };
  } catch {
    return null;
  }
}

interface LiveWebContextResult {
  contextBlock: string;
  sources: GroundingSource[];
}

async function fetchLiveWebContext(
  userPrompt: string,
  localDateTime: string,
): Promise<LiveWebContextResult | null> {
  try {
    const query = buildLiveSearchQuery(userPrompt);
    const lower = userPrompt.toLowerCase();
    const isGeneralNewsQuery =
      /\b(?:top|latest|breaking|today'?s?|today’s)\s+(?:global\s+|world\s+|india\s+)?(?:news|headlines|updates)\b/i.test(
        userPrompt,
      );
    const wantsCrypto = /\b(?:bitcoin|btc|ethereum|eth|solana|sol|dogecoin|crypto)\b/i.test(lower);
    const wantsForex = /\b(?:usd|inr|euro|eur|gbp|pound|exchange\s+rate|dollar|rupee)\b/i.test(
      lower,
    );
    const wantsFactOrOfficeholder =
      /\b(?:who\s+(?:is|was|directed|invented|discovered|won)|what\s+(?:is|was)|president|prime\s+minister|pm|cm|ceo|chief\s+minister|governor|capital|winner|chancellor|king|oscar|nobel|science|history|cinema|movie|space|nasa|isro)\b/i.test(
        lower,
      );

    const wantsWeatherOrAqi = detectWeatherOrAqiQuery(userPrompt).isWeatherOrAqi;
    const explicitlyWantsNews = /\b(?:news|headlines|updates|khabar)\b/i.test(lower);
    const wantsCricket =
      /\b(?:cricket|live\s+score|match\s+score|cricbuzz|espncricinfo|ipl|wpl|t20|odi|test\s+match|scoreboard|scorecard|runs|wickets|overs|aaj\s+ka\s+match|match\s+today|match\s+ka\s+score|(?:ind|india|aus|australia|eng|england|pak|pakistan|sa|nz|wi|sl|ban|afg)\s+vs\s+(?:ind|india|aus|australia|eng|england|pak|pakistan|sa|nz|wi|sl|ban|afg))\b/i.test(
        lower,
      );

    const tasks: Array<Promise<{ notes: string[]; sources: GroundingSource[] }>> = [];

    // 0. ESPNcricinfo live cricket scores RSS feed
    if (wantsCricket) {
      tasks.push(
        (async () => {
          const res = await fetch('https://static.cricinfo.com/rss/livescores.xml', {
            headers: { 'User-Agent': 'Mozilla/5.0' },
            signal: AbortSignal.timeout(4000),
          });
          if (!res.ok) return { notes: [], sources: [] };
          const xml = await res.text();
          const allMatches = parseCricinfoRssItems(xml, 20);
          const relevantMatches = filterRelevantCricketItems(userPrompt, allMatches);
          if (relevantMatches.length === 0) return { notes: [], sources: [] };

          const notes = [
            `[ESPNcricinfo Live Cricket Scores Feed (${localDateTime})]:`,
            ...relevantMatches.map((m, idx) => `${idx + 1}. ${m.title}`),
          ];
          const topMatch = relevantMatches[0];
          return {
            notes,
            sources: [
              {
                title: 'ESPNcricinfo',
                uri: topMatch.link,
              },
            ],
          };
        })().catch(() => ({ notes: [], sources: [] })),
      );
    }

    // 1. Google News RSS live search (only for non-weather queries or when news is explicitly asked)
    if (!wantsWeatherOrAqi || explicitlyWantsNews) {
      tasks.push(
        (async () => {
          const rssUrl = `https://news.google.com/rss/search?q=${encodeURIComponent(query)}&hl=en-IN&gl=IN&ceid=IN:en`;
          const res = await fetch(rssUrl, { signal: AbortSignal.timeout(4000) });
          if (!res.ok) return { notes: [], sources: [] };
          const xml = await res.text();
          let items = parseGoogleNewsRssItems(xml, 6);

          // Only pull general top headlines when the user explicitly asked for top/breaking/today's news
          if (isGeneralNewsQuery) {
            const topRes = await fetch('https://news.google.com/rss?hl=en-IN&gl=IN&ceid=IN:en', {
              signal: AbortSignal.timeout(3500),
            }).catch(() => null);
            if (topRes?.ok) {
              const topXml = await topRes.text();
              const topItems = parseGoogleNewsRssItems(topXml, 5);
              const seen = new Set(items.map((i) => i.title));
              for (const item of topItems) {
                if (!seen.has(item.title)) {
                  seen.add(item.title);
                  items.push(item);
                }
              }
            }
          }

          items = filterRelevantNewsItems(userPrompt, items).slice(0, 4);
          if (items.length === 0) return { notes: [], sources: [] };

          const notes = items.map(
            (item, idx) =>
              `${idx + 1}. [${item.publisher}${item.pubDate ? ` | ${item.pubDate}` : ''}] ${item.title}`,
          );
          const sources: GroundingSource[] = items.slice(0, 2).map((item) => ({
            title: `${item.publisher}: ${item.title.replace(/\s+-\s+[^-]+$/, '').slice(0, 48)}`,
            uri: item.link,
          }));
          return { notes, sources };
        })().catch(() => ({ notes: [], sources: [] })),
      );
    }

    // 2. CoinGecko live crypto prices
    if (wantsCrypto) {
      tasks.push(
        (async () => {
          const res = await fetch(
            'https://api.coingecko.com/api/v3/simple/price?ids=bitcoin,ethereum,solana,dogecoin,ripple&vs_currencies=usd,inr',
            { signal: AbortSignal.timeout(3500) },
          );
          if (!res.ok) return { notes: [], sources: [] };
          const data = (await res.json()) as Record<string, { usd?: number; inr?: number }>;
          const parts: string[] = [];
          for (const [coin, prices] of Object.entries(data)) {
            if (prices?.usd !== undefined) {
              parts.push(
                `${coin.toUpperCase()}: $${prices.usd.toLocaleString('en-US')} USD${
                  prices.inr !== undefined ? ` (₹${prices.inr.toLocaleString('en-IN')} INR)` : ''
                }`,
              );
            }
          }
          if (parts.length === 0) return { notes: [], sources: [] };
          return {
            notes: [`[CoinGecko Live Crypto Spot Prices]: ${parts.join(' | ')}`],
            sources: [{ title: 'CoinGecko Live Prices', uri: 'https://www.coingecko.com/' }],
          };
        })().catch(() => ({ notes: [], sources: [] })),
      );
    }

    // 3. Open Exchange Rates live forex
    if (wantsForex) {
      tasks.push(
        (async () => {
          const res = await fetch('https://open.er-api.com/v6/latest/USD', {
            signal: AbortSignal.timeout(3500),
          });
          if (!res.ok) return { notes: [], sources: [] };
          const data = (await res.json()) as {
            time_last_update_utc?: string;
            rates?: Record<string, number>;
          };
          const r = data.rates;
          if (!r) return { notes: [], sources: [] };
          return {
            notes: [
              `[Live Exchange Rates vs 1 USD (${data.time_last_update_utc || 'latest'})]: INR=${r.INR ?? 'N/A'}, EUR=${r.EUR ?? 'N/A'}, GBP=${r.GBP ?? 'N/A'}, JPY=${r.JPY ?? 'N/A'}`,
            ],
            sources: [{ title: 'ExchangeRate-API Live', uri: 'https://www.exchangerate-api.com/' }],
          };
        })().catch(() => ({ notes: [], sources: [] })),
      );
    }

    // 4. Wikipedia live search + top summary for officeholders / factual queries
    if (wantsFactOrOfficeholder) {
      tasks.push(
        (async () => {
          const searchRes = await fetch(
            `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&srlimit=2&format=json`,
            { signal: AbortSignal.timeout(3500) },
          );
          if (!searchRes.ok) return { notes: [], sources: [] };
          const searchJson = (await searchRes.json()) as {
            query?: { search?: Array<{ title: string }> };
          };
          const topTitle = searchJson.query?.search?.[0]?.title;
          if (!topTitle) return { notes: [], sources: [] };
          const sumRes = await fetch(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle.replace(/\s+/g, '_'))}`,
            { signal: AbortSignal.timeout(3500) },
          );
          if (!sumRes.ok) return { notes: [], sources: [] };
          const sumJson = (await sumRes.json()) as {
            title?: string;
            extract?: string;
            content_urls?: { desktop?: { page?: string } };
          };
          if (!sumJson.extract) return { notes: [], sources: [] };
          const pageUrl =
            sumJson.content_urls?.desktop?.page ||
            `https://en.wikipedia.org/wiki/${encodeURIComponent(topTitle.replace(/\s+/g, '_'))}`;
          return {
            notes: [`[Wikipedia Live Reference — ${sumJson.title || topTitle}]: ${sumJson.extract.slice(0, 650)}`],
            sources: [{ title: `Wikipedia: ${sumJson.title || topTitle}`, uri: pageUrl }],
          };
        })().catch(() => ({ notes: [], sources: [] })),
      );
    }

    const settled = await Promise.all(tasks);
    const allNotes = settled.flatMap((s) => s.notes);
    const allSources = settled.flatMap((s) => s.sources);

    if (allNotes.length === 0) return null;

    const contextBlock = [
      `[VERIFIED LIVE WEB SEARCH RESULTS RETRIEVED AT ${localDateTime}]`,
      ...allNotes,
      'Use ONLY these live retrieved facts (plus any Open-Meteo telemetry above) and the exact current local date/time. Cite figures accurately with source names and timestamps without inventing unverified metrics.',
    ].join('\n');

    return {
      contextBlock,
      sources: allSources,
    };
  } catch {
    return null;
  }
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.API_KEY || process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in the server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

interface IncomingMessage {
  role: 'user' | 'assistant';
  content: string;
  attachments?: AttachmentItem[];
}

function buildGeminiContents(messages: IncomingMessage[]): Content[] {
  const contents: Content[] = [];
  for (const msg of messages) {
    const parts: Part[] = [];
    if (Array.isArray(msg.attachments)) {
      for (const att of msg.attachments) {
        if (att.textContent) {
          parts.push({
            text: `[Attached File: ${att.name} (${att.mimeType || 'text/plain'})]\n\`\`\`\n${att.textContent}\n\`\`\``,
          });
        } else if (att.base64Data && att.mimeType) {
          parts.push({
            inlineData: {
              mimeType: att.mimeType,
              data: att.base64Data,
            },
          });
        }
      }
    }
    if (msg.content?.trim()) {
      parts.push({ text: msg.content });
    }
    if (parts.length > 0) {
      contents.push({
        role: msg.role === 'assistant' ? 'model' : 'user',
        parts,
      });
    }
  }
  return contents;
}

function parseApiError(err: unknown): { status: number; message: string } {
  const { status, rawMessage } = extractErrorStatusAndMessage(err);

  if (rawMessage.includes('GEMINI_API_KEY')) {
    return {
      status: 500,
      message:
        'Gemini API key is missing. Please configure GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (/\btimed?\s*out\b|timeout/i.test(rawMessage)) {
    return {
      status: 504,
      message: 'This request took a bit too long—please try again or tap Regenerate!',
    };
  }
  if (isOverloadOrRateLimitError(status, rawMessage)) {
    return {
      status: status === 429 ? 429 : 503,
      message: BUSY_FRIENDLY_ERROR_MESSAGE,
    };
  }
  if (status === 403 || rawMessage.includes('PERMISSION_DENIED') || rawMessage.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message:
        'API key permission denied or invalid. Please verify your API key in Settings > Secrets.',
    };
  }
  return {
    status,
    message: BUSY_FRIENDLY_ERROR_MESSAGE,
  };
}

async function openPrimedStream<T>(streamIterable: AsyncIterable<T>): Promise<AsyncGenerator<T>> {
  const iterator = streamIterable[Symbol.asyncIterator]();
  const first = await iterator.next();
  return (async function* () {
    if (!first.done) {
      yield first.value;
    }
    while (true) {
      const next = await iterator.next();
      if (next.done) break;
      yield next.value;
    }
  })();
}

async function openChatStreamWithResilience(
  ai: GoogleGenAI,
  contents: Content[],
  liveSearchActive: boolean,
  systemInstruction: string,
  onFallbackWebContext?: () => Promise<boolean>,
) {
  const searchAttempts: Array<{ model: string; useSearch: boolean }> = liveSearchActive
    ? [
        { model: 'gemini-3.5-flash-lite', useSearch: true },
        { model: 'gemini-4-hydrogen', useSearch: true },
      ]
    : [
        { model: 'gemini-3.5-flash-lite', useSearch: false },
        { model: 'gemini-4-hydrogen', useSearch: false },
      ];

  try {
    const { result: stream } = await runWithSilentRetryAndFallback({
      attempts: searchAttempts,
      maxRetriesPerModel: MAX_SILENT_RETRIES_PER_MODEL,
      retryDelayMs: SILENT_RETRY_DELAY_MS,
      fastFallbackOnQuotaExceeded: liveSearchActive,
      execute: async (attempt) => {
        const rawStream = await withTimeout(
          ai.models.generateContentStream({
            model: attempt.model,
            contents,
            config: {
              temperature: 0.1,
              systemInstruction,
              ...(attempt.useSearch ? { tools: [{ googleSearch: {} }] } : {}),
              ...(attempt.model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          }),
          24000,
          'Gemini chat stream connect',
        );
        return withTimeout(openPrimedStream(rawStream), 24000, 'Gemini chat first token');
      },
    });
    return { stream, usedFallbackWeb: false };
  } catch (err) {
    if (!liveSearchActive) {
      throw err;
    }

    // If googleSearch tool quota or demand hits limits, retrieve server live web context
    // and retry silently across primary + backup models before ever surfacing an error.
    let fallbackSucceeded = false;
    if (onFallbackWebContext) {
      fallbackSucceeded = await onFallbackWebContext();
    }

    const { result: stream } = await runWithSilentRetryAndFallback({
      attempts: [
        { model: 'gemini-3.5-flash-lite' },
        { model: 'gemini-4-hydrogen' },
      ],
      maxRetriesPerModel: MAX_SILENT_RETRIES_PER_MODEL,
      retryDelayMs: SILENT_RETRY_DELAY_MS,
      execute: async (attempt) => {
        const rawStream = await withTimeout(
          ai.models.generateContentStream({
            model: attempt.model,
            contents,
            config: {
              temperature: 0.1,
              systemInstruction,
              ...(attempt.model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          }),
          24000,
          'Gemini fallback chat stream connect',
        );
        return withTimeout(openPrimedStream(rawStream), 24000, 'Gemini fallback first token');
      },
    });
    return { stream, usedFallbackWeb: fallbackSucceeded };
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '100mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true, service: 'vortex-server' });
  });

  app.get('/api/client-info', (req: Request, res: Response) => {
    const rawForwarded = req.headers['x-forwarded-port'];
    const forwardedCandidate = Array.isArray(rawForwarded) ? rawForwarded[0] : rawForwarded;
    const firstPortToken =
      typeof forwardedCandidate === 'string' ? forwardedCandidate.split(',')[0]?.trim() : '';
    const parsedForwarded =
      /^\d{1,5}$/.test(firstPortToken) &&
      Number(firstPortToken) >= 1 &&
      Number(firstPortToken) <= 65535
        ? firstPortToken
        : '';
    const socketPort =
      typeof req.socket?.remotePort === 'number' &&
      req.socket.remotePort >= 1 &&
      req.socket.remotePort <= 65535
        ? String(req.socket.remotePort)
        : '';
    const port = parsedForwarded || socketPort || '443';
    res.setHeader('Cache-Control', 'no-store');
    res.json({ port });
  });

  app.post('/api/chat', async (req: Request, res: Response) => {
    const {
      messages,
      webSearchEnabled = true,
      forceLiveSearch = false,
      clientDateTime,
      clientTimeZone,
      responseLength: rawResponseLength,
      rewriteTarget,
    } = req.body as {
      messages?: IncomingMessage[];
      webSearchEnabled?: boolean;
      forceLiveSearch?: boolean;
      clientDateTime?: string;
      clientTimeZone?: string;
      responseLength?: ResponseLengthMode;
      rewriteTarget?: {
        originalQuestion?: string;
        previousAnswer?: string;
      };
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Messages array is required.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();

    let clientClosed = false;
    res.on('close', () => {
      if (!res.writableEnded) {
        clientClosed = true;
      }
    });

    const sendEvent = (payload: Record<string, unknown>) => {
      if (clientClosed || res.writableEnded) return;
      res.write(`data: ${JSON.stringify(payload)}\n\n`);
    };

    try {
      const ai = createGeminiClient();
      const responseLength = normalizeResponseLength(rawResponseLength);
      const isLengthRewrite = Boolean(rewriteTarget?.previousAnswer?.trim());
      const trimmedMessages = trimChatContext(messages, MAX_CONTEXT_MESSAGES);
      const contents = buildGeminiContents(trimmedMessages);

      if (contents.length === 0) {
        sendEvent({ type: 'error', error: 'Prompt or attachment cannot be empty.', code: 400 });
        res.end();
        return;
      }

      const latestUserMessage = [...messages].reverse().find((m) => m.role === 'user');
      const latestUserPrompt = latestUserMessage?.content?.trim() ?? '';

      if (isLengthRewrite && rewriteTarget?.previousAnswer) {
        const rewritePrompt = buildLengthRewritePrompt({
          originalQuestion: rewriteTarget.originalQuestion?.trim() || latestUserPrompt || 'Answer the question',
          previousAnswer: rewriteTarget.previousAnswer,
          targetLength: responseLength,
        });
        const lastIdx = contents.length - 1;
        const lastContent = contents[lastIdx];
        if (lastContent && lastContent.role === 'user') {
          const nonTextParts = (lastContent.parts ?? []).filter((p) => !('text' in p && p.text));
          lastContent.parts = [...nonTextParts, { text: rewritePrompt }];
        } else {
          contents.push({ role: 'user', parts: [{ text: rewritePrompt }] });
        }
      }

      const isRealTimeQuery =
        !isLengthRewrite &&
        Boolean(forceLiveSearch || detectRealTimeQuery(latestUserPrompt));
      const isAcademicStudyQuery =
        !isLengthRewrite && detectAcademicStudyQuery(latestUserPrompt);
      const isFactualKnowledgeQuery =
        !isLengthRewrite && detectFactualKnowledgeQuery(latestUserPrompt);
      const toolsActive =
        !isLengthRewrite &&
        (Boolean(webSearchEnabled) || isRealTimeQuery || isAcademicStudyQuery || isFactualKnowledgeQuery);

      const istDateTime = `${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`;
      const safeLocalDateTime =
        typeof clientDateTime === 'string' && clientDateTime.trim()
          ? clientDateTime.trim().slice(0, 80)
          : istDateTime;
      const safeTimeZone =
        typeof clientTimeZone === 'string' && clientTimeZone.trim()
          ? clientTimeZone.trim().slice(0, 64)
          : undefined;

      if (isRealTimeQuery) {
        sendEvent({
          type: 'status',
          text: '🌐 Searching live web for latest verified info...',
        });
      } else if (isAcademicStudyQuery) {
        sendEvent({
          type: 'status',
          text: '📚 Verifying NCERT/Board syllabus & academic facts via Google Search...',
        });
      } else if (isFactualKnowledgeQuery && toolsActive) {
        sendEvent({
          type: 'status',
          text: '🔍 Verifying factual & general knowledge via Google Search...',
        });
      }

      let collectedSources: GroundingSource[] = [];
      let nativeGroundingChunksCount = 0;

      const systemInstruction = buildVortexSystemInstruction({
        istDateTime,
        localDateTime: safeLocalDateTime,
        timeZone: safeTimeZone,
        liveSearchActive: toolsActive,
        responseLength,
        isAcademicStudyQuery,
      });

      const attachFallbackLiveWebContext = async (): Promise<boolean> => {
        if (!latestUserPrompt || !toolsActive) return false;
        let retrievedAny = false;
        const weatherAqi = detectWeatherOrAqiQuery(latestUserPrompt);

        const [telemetry, liveWeb] = await Promise.all([
          weatherAqi.isWeatherOrAqi && weatherAqi.city
            ? fetchOpenMeteoTelemetry(weatherAqi.city)
            : Promise.resolve(null),
          fetchLiveWebContext(latestUserPrompt, istDateTime),
        ]);

        const extraBlocks: string[] = [];
        if (telemetry) {
          extraBlocks.push(telemetry.contextBlock);
          collectedSources = mergeGroundingSources(collectedSources, [telemetry.source]);
          retrievedAny = true;
        }
        if (liveWeb) {
          extraBlocks.push(liveWeb.contextBlock);
          collectedSources = mergeGroundingSources(collectedSources, liveWeb.sources);
          retrievedAny = true;
        }

        if (extraBlocks.length > 0) {
          const lastIdx = contents.length - 1;
          const lastContent = contents[lastIdx];
          if (lastContent && lastContent.role === 'user') {
            lastContent.parts = [
              ...(lastContent.parts ?? []),
              { text: `\n\n${extraBlocks.join('\n\n')}` },
            ];
          }
        }
        return retrievedAny;
      };

      const { stream, usedFallbackWeb } = await openChatStreamWithResilience(
        ai,
        contents,
        toolsActive,
        systemInstruction,
        attachFallbackLiveWebContext,
      );

      let streamedText = '';
      const consumeStream = async (activeStream: AsyncIterable<any>) => {
        for await (const chunk of activeStream) {
          const delta = chunk.text;
          if (delta) {
            streamedText += delta;
            sendEvent({ type: 'delta', text: delta });
          }
          if (toolsActive) {
            const rawChunks = chunk.candidates?.[0]?.groundingMetadata?.groundingChunks as
              | RawGroundingChunk[]
              | undefined;
            if (rawChunks && rawChunks.length > 0) {
              const parsed = extractGroundingSources(rawChunks);
              if (parsed.length > 0) {
                nativeGroundingChunksCount += parsed.length;
                collectedSources = mergeGroundingSources(collectedSources, parsed);
              }
            }
          }
        }
      };

      try {
        await consumeStream(stream);
      } catch (midStreamErr) {
        if (!streamedText) {
          throw midStreamErr;
        }
        const continuationContents: Content[] = [
          ...contents,
          { role: 'model', parts: [{ text: streamedText }] },
          {
            role: 'user',
            parts: [
              {
                text: 'Continue smoothly right where you stopped above without repeating already-written sentences, and finish the answer completely.',
              },
            ],
          },
        ];
        const { result: contStream } = await runWithSilentRetryAndFallback({
          attempts: [{ model: 'gemini-4-hydrogen' }, { model: 'gemini-3.5-flash-lite' }],
          maxRetriesPerModel: 1,
          retryDelayMs: 600,
          execute: async (attempt) => {
            const rawStream = await withTimeout(
              ai.models.generateContentStream({
                model: attempt.model,
                contents: continuationContents,
                config: {
                  temperature: 0.1,
                  systemInstruction,
                  ...(attempt.model === 'gemini-4-hydrogen'
                    ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                    : {}),
                },
              }),
              20000,
              'Gemini mid-stream continuation',
            );
            return withTimeout(openPrimedStream(rawStream), 20000, 'Gemini continuation first token');
          },
        });
        await consumeStream(contStream);
      }

      if (toolsActive) {
        const groundingMode: GroundingVerificationMode =
          nativeGroundingChunksCount > 0
            ? 'google_search'
            : usedFallbackWeb
              ? 'live_fallback'
              : 'offline';

        const filteredSources = filterRelevantSources(
          latestUserPrompt,
          collectedSources,
          true,
          3,
        );

        if (filteredSources.length > 0) {
          sendEvent({ type: 'sources', sources: filteredSources });
        }
        if (
          isRealTimeQuery ||
          groundingMode === 'google_search' ||
          groundingMode === 'live_fallback'
        ) {
          sendEvent({ type: 'verification', groundingMode });
        }
      }
      sendEvent({ type: 'done' });
      if (!res.writableEnded) {
        res.end();
      }
    } catch (err) {
      const parsed = parseApiError(err);
      sendEvent({ type: 'error', error: parsed.message, code: parsed.status });
      if (!res.writableEnded) {
        res.end();
      }
    }
  });

  app.post('/api/generate-image', async (req: Request, res: Response) => {
    const {
      prompt,
      aspectRatio: requestedRatio,
      attachment,
    } = req.body as {
      prompt?: string;
      aspectRatio?: '16:9' | '9:16' | '1:1';
      attachment?: {
        name?: string;
        mimeType?: string;
        base64Data?: string;
      };
    };

    const cleanInput = typeof prompt === 'string' ? prompt.trim() : '';

    const hasAttachment = Boolean(attachment?.base64Data);
    let inlineSourceImage: { mimeType: string; data: string } | null = null;
    if (hasAttachment && attachment) {
      const rawMime = typeof attachment.mimeType === 'string' ? attachment.mimeType.trim().toLowerCase() : '';
      const allowedMimes = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
      const normalizedMime = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
      if (!allowedMimes.has(normalizedMime)) {
        res.status(400).json({
          error: 'Unsupported image format. Please upload a PNG, JPEG, WebP, or GIF image.',
        });
        return;
      }
      const rawData = typeof attachment.base64Data === 'string' ? attachment.base64Data.trim() : '';
      const strippedBase64 = rawData.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '').replace(/\s+/g, '');
      if (!strippedBase64 || strippedBase64.length > 18_000_000) {
        res.status(400).json({
          error: 'The uploaded image is invalid or too large. Please try a smaller image.',
        });
        return;
      }
      inlineSourceImage = { mimeType: normalizedMime, data: strippedBase64 };
    }

    if (!cleanInput && !inlineSourceImage) {
      res.status(400).json({ error: 'Prompt is required for image generation.' });
      return;
    }

    const effectivePrompt = cleanInput || 'Enhance and polish this image naturally.';
    const aspectRatio = requestedRatio || resolveMediaAspectRatio(effectivePrompt, '1:1');
    const negativePrompt = DEFAULT_MEDIA_NEGATIVE_PROMPT;
    const seed = Date.now();
    const isEditMode = Boolean(inlineSourceImage);

    try {
      const ai = createGeminiClient();

      // 1. Primary text-to-image engine: Google Imagen 3 (imagen-3.0-generate-002)
      let primaryError: unknown = null;
      if (!inlineSourceImage) {
        try {
          const imagenRes = await withTimeout(
            ai.models.generateImages({
              model: 'imagen-3.0-generate-002',
              prompt: effectivePrompt,
              config: {
                numberOfImages: 1,
                aspectRatio,
                outputMimeType: 'image/png',
              },
            }),
            35000,
            'Imagen 3 image generation',
          );
          const generated = imagenRes.generatedImages?.[0]?.image;
          if (generated?.imageBytes) {
            res.json({
              imageUrl: `data:${generated.mimeType || 'image/png'};base64,${generated.imageBytes}`,
              enhancedPrompt: effectivePrompt,
              negativePrompt,
              aspectRatio,
              engine: 'gemini',
              model: 'imagen-3.0-generate-002',
              isEdit: false,
              seed,
            });
            return;
          }
        } catch (imgErr) {
          primaryError = imgErr;
          const { status, rawMessage } = extractErrorStatusAndMessage(imgErr);
          console.warn(
            '[generate-image] imagen-3.0-generate-002 unavailable, trying gemini-2.5-flash-image:',
            status,
            rawMessage.slice(0, 140),
          );
        }
      }

      // 2. Fallback & image-to-image editing engine: Gemini 2.5 Flash Image (Nano Banana)
      const contents = inlineSourceImage
        ? [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType: inlineSourceImage.mimeType,
                    data: inlineSourceImage.data,
                  },
                },
                {
                  text: `Edit the provided image strictly according to this request, keeping unrelated details, subjects, and any requested text accurate and consistent: ${effectivePrompt}`,
                },
              ],
            },
          ]
        : `${effectivePrompt}\n\nRender with crisp, authentic detail and accurate spelling for any requested text. Avoid: ${negativePrompt}`;

      let response;
      try {
        response = await withTimeout(
          ai.models.generateContent({
            model: 'gemini-2.5-flash-image',
            contents,
            config: {
              responseModalities: [Modality.IMAGE],
              imageConfig: {
                aspectRatio,
              },
            },
          }),
          45000,
          'Gemini image generation',
        );
      } catch (flashErr) {
        throw flashErr ?? primaryError;
      }

      const candidate = response.candidates?.[0];
      const parts = candidate?.content?.parts ?? [];
      let inlineImage: { data: string; mimeType: string } | null = null;
      let textFeedback = '';

      for (const part of parts) {
        if (part.thought) continue;
        if (part.inlineData?.data && !inlineImage) {
          inlineImage = {
            data: part.inlineData.data,
            mimeType: part.inlineData.mimeType || 'image/png',
          };
        } else if (typeof part.text === 'string' && part.text.trim()) {
          textFeedback += `${part.text.trim()} `;
        }
      }

      if (!inlineImage) {
        const finishReason = String(candidate?.finishReason ?? '');
        const cleanFeedback = textFeedback.trim();
        const isSafetyBlock =
          /SAFETY|PROHIBITED|BLOCKLIST|RECITATION|IMAGE_SAFETY|NO_IMAGE/i.test(finishReason);
        res.status(422).json({
          error: isSafetyBlock
            ? 'This image request could not be generated due to safety guidelines. Please try rephrasing your prompt.'
            : cleanFeedback
              ? `Gemini could not produce an image for that request: ${cleanFeedback}`
              : 'Gemini did not return an image for this prompt. Please try describing the scene slightly differently.',
          code: 'NO_IMAGE_RETURNED',
        });
        return;
      }

      res.json({
        imageUrl: `data:${inlineImage.mimeType};base64,${inlineImage.data}`,
        enhancedPrompt: effectivePrompt,
        negativePrompt,
        aspectRatio,
        engine: 'gemini',
        model: 'gemini-2.5-flash-image',
        isEdit: isEditMode,
        seed,
      });
    } catch (err) {
      const { status, rawMessage } = extractErrorStatusAndMessage(err);

      if (rawMessage.includes('GEMINI_API_KEY')) {
        console.warn('[generate-image] Missing GEMINI_API_KEY');
        res.status(500).json({
          error: 'Gemini API key is missing. Please configure GEMINI_API_KEY in Settings > Secrets.',
          code: 'MISSING_API_KEY',
        });
        return;
      }

      if (
        status === 429 ||
        /RESOURCE_EXHAUSTED|quota|rate[\s_-]*limit|too\s+many\s+requests|limit:\s*0/i.test(
          rawMessage,
        )
      ) {
        console.warn('[generate-image] Upstream image service busy:', status);
        res.status(503).json({
          error: 'Image server is momentarily busy—please tap Regenerate to continue.',
          code: 'TEMPORARILY_BUSY',
        });
        return;
      }

      if (/\btimed?\s*out\b|timeout/i.test(rawMessage)) {
        res.status(504).json({
          error: 'Gemini took too long to generate this image. Please try again in a moment.',
          code: 'TIMEOUT',
        });
        return;
      }

      if (
        status === 403 ||
        rawMessage.includes('PERMISSION_DENIED') ||
        rawMessage.includes('API_KEY_INVALID')
      ) {
        res.status(403).json({
          error:
            'API key permission denied or invalid for Gemini/Imagen image generation. Please check GEMINI_API_KEY in Settings > Secrets.',
          code: 'AUTH_ERROR',
        });
        return;
      }

      console.warn('[generate-image] Gemini/Imagen error:', status, rawMessage.slice(0, 180));
      res.status(status >= 400 && status < 600 ? status : 500).json({
        error: 'Unable to generate the image with Gemini/Imagen right now. Please try again in a moment.',
        code: 'GENERATION_FAILED',
      });
    }
  });

  app.post('/api/generate-svg-art', async (req: Request, res: Response) => {
    const { prompt } = req.body as { prompt?: string };
    const cleanInput = typeof prompt === 'string' ? prompt.trim() : '';

    if (!cleanInput) {
      res.status(400).json({ error: 'Prompt is required for SVG art generation.' });
      return;
    }

    const exactCleanPrompt = cleanExactImagePrompt(cleanInput) || cleanInput;
    const seed = Date.now();

    const SVG_ART_INSTRUCTION = `You are Vortex Vector Art Studio, an elite master SVG digital illustrator.
Create a rich, multi-layered, shaded, high-definition vector illustration strictly depicting the user's exact request.

STRICT RULES:
1. Output ONLY raw valid <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 800" width="800" height="800">...</svg> markup. Do NOT wrap in markdown code fences and do NOT add any prose before or after.
2. Faithfully depict EVERY key element, character, pose, lighting, and setting from the prompt—never substitute unrelated objects.
3. Visual Depth & Craftsmanship:
   - Include a rich <defs> section with multiple <linearGradient>, <radialGradient>, and subtle <filter> glow/drop-shadow definitions.
   - Compose layered depth: atmospheric sky/background, mid-ground scenery, and a crisp, detailed multi-part foreground subject with highlights, rim light, shading, and texture paths.
4. Security & Compatibility:
   - Never include <script>, <foreignObject>, inline event attributes (onload/onclick), or external http image/href links.
   - Keep the bottom-right corner visually clean/balanced.`;

    let finalSvg: string | null = null;
    try {
      const ai = createGeminiClient();
      const { result } = await runWithSilentRetryAndFallback({
        attempts: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        maxRetriesPerModel: MAX_SILENT_RETRIES_PER_MODEL,
        retryDelayMs: SILENT_RETRY_DELAY_MS,
        execute: async (model) => {
          const response = await withTimeout(
            ai.models.generateContent({
              model,
              contents: `Create a rich, high-detail shaded 800x800 SVG illustration of: ${exactCleanPrompt}`,
              config: {
                systemInstruction: SVG_ART_INSTRUCTION,
                ...(model === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
              },
            }),
            18000,
            'SVG art generation',
          );
          const candidateSvg = sanitizeSvgIllustration(response.text ?? '');
          if (!candidateSvg || candidateSvg.length <= 180) {
            throw new Error('SVG generator returned empty response.');
          }
          return candidateSvg;
        },
      });
      finalSvg = result;
    } catch {
      // Fall through to deterministic cosmic SVG fallback
    }

    const safeSvg = finalSvg ?? buildEmergencyFallbackSvg(exactCleanPrompt);
    res.json({
      imageUrl: svgToDataUri(safeSvg),
      enhancedPrompt: exactCleanPrompt,
      engine: 'gemini-svg',
      seed,
    });
  });

  app.post('/api/prepare-image-prompt', async (req: Request, res: Response) => {
    const { prompt, attachment } = req.body as {
      prompt?: string;
      attachment?: { name?: string; mimeType?: string; base64Data?: string };
    };
    const rawPrompt = typeof prompt === 'string' ? prompt.trim() : '';
    const hasAttachedImage = Boolean(attachment?.base64Data && attachment?.mimeType);

    if (!rawPrompt && !hasAttachedImage) {
      res.status(400).json({ error: 'Prompt or image attachment is required.' });
      return;
    }

    const fallbackClean =
      cleanExactImagePrompt(rawPrompt) || rawPrompt || 'Futuristic cosmic artwork';
    const aspectRatio = resolveMediaAspectRatio(rawPrompt, '1:1');
    const negativePrompt = DEFAULT_MEDIA_NEGATIVE_PROMPT;

    try {
      const ai = createGeminiClient();

      if (hasAttachedImage && attachment?.base64Data && attachment?.mimeType) {
        const visionInstruction = buildVisionEditImagePromptInstruction();
        const editRequest =
          rawPrompt || 'Enhance lighting and restyle into a cinematic ultra-HD portrait.';
        const parts: Part[] = [
          {
            inlineData: {
              mimeType: attachment.mimeType,
              data: attachment.base64Data,
            },
          },
          {
            text: `Original Image + Edit Instruction: "${editRequest}".
Inspect the attached image carefully (face, hair, pose, clothing, objects, framing) and write one hyper-detailed photorealistic image-generation prompt preserving the exact person/subject while applying the edit.`,
          },
        ];

        try {
          const { result: visionPrompt } = await runWithSilentRetryAndFallback({
            attempts: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
            maxRetriesPerModel: MAX_SILENT_RETRIES_PER_MODEL,
            retryDelayMs: SILENT_RETRY_DELAY_MS,
            execute: async (model) => {
              const response = await withTimeout(
                ai.models.generateContent({
                  model,
                  contents: [{ role: 'user', parts }],
                  config: {
                    systemInstruction: visionInstruction,
                    ...(model === 'gemini-4-hydrogen'
                      ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                      : {}),
                  },
                }),
                16000,
                'Vision edit prompt',
              );
              const cleaned = (response.text ?? '').trim().replace(/^["'`]+|["'`]+$/g, '');
              if (!cleaned) {
                throw new Error('Empty vision prompt response');
              }
              return cleaned;
            },
          });

          res.json({
            enhancedPrompt: visionPrompt,
            negativePrompt,
            aspectRatio,
            strategy: 'vision_edit',
          });
          return;
        } catch {
          res.json({
            enhancedPrompt: fallbackClean,
            negativePrompt,
            aspectRatio,
            strategy: 'vision_edit',
          });
          return;
        }
      }

      // Subject Appearance Research via Google Search BEFORE Image Generation
      const lookupInstruction = buildSearchGroundedImagePromptInstruction();
      const searchAttempts: Array<{ model: string; useSearch: boolean }> = [
        { model: 'gemini-3.5-flash-lite', useSearch: true },
        { model: 'gemini-4-hydrogen', useSearch: true },
        { model: 'gemini-3.5-flash-lite', useSearch: false },
        { model: 'gemini-4-hydrogen', useSearch: false },
      ];

      let searchReferenceNote = '';
      try {
        const { result } = await runWithSilentRetryAndFallback({
          attempts: searchAttempts,
          maxRetriesPerModel: 2,
          retryDelayMs: 500,
          fastFallbackOnQuotaExceeded: true,
          execute: async (attempt) => {
            if (!attempt.useSearch && !searchReferenceNote) {
              const topicQuery =
                extractTopicKeywords(fallbackClean).slice(0, 3).join(' ') || fallbackClean;
              const wikiRes = await fetch(
                `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(topicQuery)}&srlimit=1&format=json`,
                { signal: AbortSignal.timeout(2500) },
              ).catch(() => null);
              if (wikiRes?.ok) {
                const wikiJson = (await wikiRes.json()) as {
                  query?: { search?: Array<{ title: string }> };
                };
                const title = wikiJson.query?.search?.[0]?.title;
                if (title) {
                  const sumRes = await fetch(
                    `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title.replace(/\s+/g, '_'))}`,
                    { signal: AbortSignal.timeout(2500) },
                  ).catch(() => null);
                  if (sumRes?.ok) {
                    const sumJson = (await sumRes.json()) as { extract?: string };
                    if (sumJson.extract) {
                      searchReferenceNote = `\nReference details about subject (${title}): ${sumJson.extract.slice(0, 500)}`;
                    }
                  }
                }
              }
            }

            const response = await withTimeout(
              ai.models.generateContent({
                model: attempt.model,
                contents: `User Image Request: "${rawPrompt || fallbackClean}"${searchReferenceNote}
Look up any named real person, celebrity, character, landmark, or iconic subject first, extract their accurate facial features, hairstyle, beard, iconic attire/jersey, or architectural appearance, and synthesize ONE vivid photorealistic 4K cinematic image prompt staying 100% faithful to the user's exact scene.`,
                config: {
                  systemInstruction: lookupInstruction,
                  ...(attempt.useSearch ? { tools: [{ googleSearch: {} }] } : {}),
                  ...(attempt.model === 'gemini-4-hydrogen'
                    ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                    : {}),
                },
              }),
              16000,
              'Subject appearance lookup',
            );

            let groundedPrompt = (response.text ?? '')
              .trim()
              .replace(/^["'`]+|["'`]+$/g, '');
            if (groundedPrompt.length > 920) {
              groundedPrompt = groundedPrompt.slice(0, 920).replace(/\s+\S*$/, '').trim();
            }
            if (!groundedPrompt) {
              throw new Error('Empty subject lookup response');
            }
            const hasSearchChunks = Boolean(
              response.candidates?.[0]?.groundingMetadata?.groundingChunks?.length,
            );
            return {
              enhancedPrompt: groundedPrompt,
              negativePrompt,
              aspectRatio,
              strategy: hasSearchChunks
                ? 'search_grounded'
                : searchReferenceNote
                  ? 'web_grounded'
                  : 'direct',
            };
          },
        });
        res.json(result);
        return;
      } catch {
        res.json({
          enhancedPrompt: fallbackClean,
          negativePrompt,
          aspectRatio,
          strategy: 'direct',
        });
      }
    } catch {
      res.json({
        enhancedPrompt: fallbackClean,
        negativePrompt,
        aspectRatio,
        strategy: 'direct',
      });
    }
  });

  app.post('/api/enhance-image-prompt', async (req: Request, res: Response) => {
    const { prompt } = req.body as { prompt?: string };
    const cleanInput = typeof prompt === 'string' ? prompt.replace(/\s+/g, ' ').trim() : '';

    if (!cleanInput) {
      res.status(400).json({ error: 'Prompt is required for image generation.' });
      return;
    }

    const IMAGE_ENHANCER_INSTRUCTION =
      'Rewrite this user request into a vivid, highly detailed, photorealistic DALL-E 3 / GPT-Image style visual prompt (under 60 words) describing realistic human facial features, natural lighting, cinematic 35mm camera composition, and rich background details. Output ONLY the enhanced prompt text, nothing else.';

    try {
      const ai = createGeminiClient();
      const { result: enhancedPrompt } = await runWithSilentRetryAndFallback({
        attempts: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        maxRetriesPerModel: 0,
        retryDelayMs: 200,
        fastFallbackOnQuotaExceeded: true,
        execute: async (model) => {
          const response = await withTimeout(
            ai.models.generateContent({
              model,
              contents: cleanInput,
              config: {
                systemInstruction: IMAGE_ENHANCER_INSTRUCTION,
                ...(model === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
              },
            }),
            4500,
            'ChatGPT-style prompt director',
          );
          let cleaned = (response.text ?? '')
            .replace(/```[\s\S]*?```/g, '')
            .replace(/^["'`]+|["'`]+$/g, '')
            .replace(/\s+/g, ' ')
            .trim();
          const words = cleaned.split(' ').filter(Boolean);
          if (words.length > 60) {
            cleaned = words.slice(0, 60).join(' ').replace(/[,;:.!?-]+$/, '').trim();
          }
          if (!cleaned) {
            throw new Error('Empty enhanced prompt response');
          }
          return cleaned;
        },
      });

      res.json({ enhancedPrompt, enhanced: true });
    } catch {
      // Never block image generation on rate limits or transient text errors
      res.json({ enhancedPrompt: cleanInput, enhanced: false });
    }
  });

  const visionImageCache = new Map<string, { buffer: Buffer; contentType: string }>();

  const parseAllowedPollinationsUrl = (rawUrl: string): URL | null => {
    try {
      const parsed = new URL(rawUrl);
      if (
        parsed.protocol === 'https:' &&
        parsed.hostname === 'image.pollinations.ai' &&
        parsed.pathname.startsWith('/prompt/')
      ) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  };

  const cacheVisionImage = (url: string, buffer: Buffer, contentType: string) => {
    if (visionImageCache.has(url)) {
      visionImageCache.delete(url);
    }
    visionImageCache.set(url, { buffer, contentType });
    if (visionImageCache.size > 20) {
      const oldestKey = visionImageCache.keys().next().value;
      if (oldestKey) visionImageCache.delete(oldestKey);
    }
  };

  app.get('/api/vision-image', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const parsedUrl = parseAllowedPollinationsUrl(rawUrl);
    if (!parsedUrl) {
      res.status(403).json({ status: 'error', error: 'Only Pollinations AI image URLs are allowed.' });
      return;
    }

    const cacheKey = parsedUrl.toString();
    const cached = visionImageCache.get(cacheKey);
    if (cached) {
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(cached.buffer);
      return;
    }

    try {
      const upstream = await fetch(cacheKey);
      if (upstream.status === 402 || upstream.status === 429 || upstream.status === 503) {
        const retryHeader = Number(upstream.headers.get('Retry-After'));
        const defaultWait = upstream.status === 402 ? 45 : 10;
        const retryAfterSeconds =
          Number.isFinite(retryHeader) && retryHeader > 0
            ? Math.min(Math.max(Math.ceil(retryHeader), 4), 60)
            : defaultWait;
        res.status(200).json({
          status: 'busy',
          retryAfterSeconds,
          reason:
            upstream.status === 402
              ? 'Free Flux studio cooldown (1 image / 45s)'
              : 'Free Flux studio queue is busy',
        });
        return;
      }

      if (!upstream.ok) {
        res.status(200).json({
          status: 'error',
          error: `Image generator returned status ${upstream.status}.`,
        });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      if (!contentType.startsWith('image/')) {
        res.status(200).json({ status: 'error', error: 'Upstream returned non-image response.' });
        return;
      }

      const buffer = Buffer.from(await upstream.arrayBuffer());
      cacheVisionImage(cacheKey, buffer, contentType);
      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(buffer);
    } catch {
      res.status(200).json({ status: 'error', error: 'Network error reaching image generator.' });
    }
  });

  const parseAllowedPublicImageUrl = (rawUrl: string): URL | null => {
    try {
      const parsed = new URL(rawUrl);
      if (parsed.protocol !== 'https:') return null;
      const host = parsed.hostname.toLowerCase();
      if (
        host === 'localhost' ||
        host === '127.0.0.1' ||
        host === '0.0.0.0' ||
        host === '::1' ||
        host.endsWith('.local') ||
        host.endsWith('.internal') ||
        /^10\./.test(host) ||
        /^192\.168\./.test(host) ||
        /^169\.254\./.test(host) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(host)
      ) {
        return null;
      }
      return parsed;
    } catch {
      return null;
    }
  };

  app.get('/api/download-image', async (req: Request, res: Response) => {
    const rawUrl = typeof req.query.url === 'string' ? req.query.url : '';
    const parsedUrl = parseAllowedPublicImageUrl(rawUrl);
    if (!parsedUrl) {
      res.status(403).json({ error: 'Only valid public HTTPS image URLs are allowed.' });
      return;
    }

    const cacheKey = parsedUrl.toString();
    const cached = visionImageCache.get(cacheKey);
    if (cached) {
      const ext = cached.contentType.includes('png')
        ? 'png'
        : cached.contentType.includes('webp')
          ? 'webp'
          : 'jpg';
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="vortex-vision-hd.${ext}"`);
      res.send(cached.buffer);
      return;
    }

    try {
      const upstream = await fetch(cacheKey);
      if (!upstream.ok) {
        res.status(upstream.status).json({ error: 'Unable to fetch HD image from upstream.' });
        return;
      }
      const contentType = upstream.headers.get('content-type') || 'image/jpeg';
      const ext = contentType.includes('png') ? 'png' : contentType.includes('webp') ? 'webp' : 'jpg';
      const buffer = Buffer.from(await upstream.arrayBuffer());
      cacheVisionImage(cacheKey, buffer, contentType);

      res.setHeader('Content-Type', contentType);
      res.setHeader('Content-Disposition', `attachment; filename="vortex-vision-hd.${ext}"`);
      res.send(buffer);
    } catch {
      res.status(502).json({ error: 'Failed to download generated image.' });
    }
  });

  const indianTtsAudioCache = new Map<string, { buffer: Buffer; contentType: string }>();

  app.get('/api/tts', async (req: Request, res: Response) => {
    const rawLang = typeof req.query.tl === 'string' ? req.query.tl.trim() : 'en-IN';
    const rawText = typeof req.query.q === 'string' ? req.query.q.trim() : '';

    if (!rawText) {
      res.status(400).json({ error: 'Query parameter q is required.' });
      return;
    }

    const lowerLang = rawLang.replace(/_/g, '-').toLowerCase();
    const normalizedTl =
      lowerLang === 'hi' || lowerLang === 'hi-in'
        ? 'hi'
        : lowerLang === 'en-in' || lowerLang === 'en'
          ? 'en-IN'
          : null;

    if (!normalizedTl) {
      res.status(400).json({ error: 'Only en-IN and hi languages are supported.' });
      return;
    }

    const chunk = rawText.slice(0, 200).trim();
    const cacheKey = `${normalizedTl}:${chunk}`;
    const cached = indianTtsAudioCache.get(cacheKey);
    if (cached) {
      indianTtsAudioCache.delete(cacheKey);
      indianTtsAudioCache.set(cacheKey, cached);
      res.setHeader('Content-Type', cached.contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(cached.buffer);
      return;
    }

    try {
      const upstreamUrl = `https://translate.google.com/translate_tts?ie=UTF-8&client=tw-ob&tl=${encodeURIComponent(
        normalizedTl,
      )}&q=${encodeURIComponent(chunk)}`;
      const upstream = await fetch(upstreamUrl, {
        headers: {
          'User-Agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
          Referer: 'https://translate.google.com/',
        },
        signal: AbortSignal.timeout(6500),
      });

      if (!upstream.ok) {
        res.status(502).json({ error: `TTS upstream returned ${upstream.status}` });
        return;
      }

      const contentType = upstream.headers.get('content-type') || 'audio/mpeg';
      if (!contentType.startsWith('audio/')) {
        res.status(502).json({ error: 'TTS upstream did not return audio.' });
        return;
      }

      const buffer = Buffer.from(await upstream.arrayBuffer());
      if (buffer.length < 64) {
        res.status(502).json({ error: 'TTS upstream returned empty audio.' });
        return;
      }

      indianTtsAudioCache.set(cacheKey, { buffer, contentType });
      if (indianTtsAudioCache.size > 150) {
        const oldestKey = indianTtsAudioCache.keys().next().value;
        if (oldestKey) indianTtsAudioCache.delete(oldestKey);
      }

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400');
      res.send(buffer);
    } catch {
      res.status(502).json({ error: 'Indian neural TTS stream unavailable.' });
    }
  });

  app.post('/api/prepare-video-prompt', async (req: Request, res: Response) => {
    const body = req.body as { prompt?: string; aspectRatio?: '16:9' | '9:16' };
    const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';

    if (!rawPrompt) {
      res.status(400).json({ error: 'Prompt is required to prepare a cinematic video prompt.' });
      return;
    }

    const fallbackEnhanced = buildFallbackCinematicVideoPrompt(rawPrompt);
    const resolved = resolveMediaAspectRatio(rawPrompt, '16:9');
    const aspectRatio: '16:9' | '9:16' =
      body.aspectRatio === '9:16' || resolved === '9:16' ? '9:16' : '16:9';
    const negativePrompt = DEFAULT_MEDIA_NEGATIVE_PROMPT;

    try {
      const ai = createGeminiClient();
      const enhancedPrompt = await runWithSilentRetryAndFallback({
        attempts: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        maxRetriesPerModel: MAX_SILENT_RETRIES_PER_MODEL,
        retryDelayMs: SILENT_RETRY_DELAY_MS,
        execute: async (model) => {
          const response = await withTimeout(
            ai.models.generateContent({
              model,
              contents: `User Simple Video Idea: "${rawPrompt}"
Convert this idea into ONE highly detailed, cinematic, 4K realistic AI video generation prompt in English including camera angle, cinematic lighting, high frame rate, realistic textures, and smooth motion, staying 100% faithful to the exact scene description. Return ONLY the enhanced prompt.`,
              config: {
                systemInstruction: buildCinematicVideoPromptInstruction(),
                ...(model === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
              },
            }),
            15000,
            'Cinematic video prompt preparation',
          );
          const cleaned = (response.text ?? '')
            .trim()
            .replace(/^```[\s\S]*?\n|```$/g, '')
            .replace(/^["'`]+|["'`]+$/g, '')
            .trim();
          if (!cleaned || cleaned.length < 24) {
            throw new Error('Empty enhanced video prompt response');
          }
          return cleaned;
        },
      });
      res.json({
        enhancedPrompt: enhancedPrompt.result,
        negativePrompt,
        aspectRatio,
      });
    } catch {
      res.json({
        enhancedPrompt: fallbackEnhanced,
        negativePrompt,
        aspectRatio,
      });
    }
  });

  app.post('/api/video/director', async (req: Request, res: Response) => {
    const body = req.body as {
      prompt?: string;
      enhancedPrompt?: string;
      aspectRatio?: '16:9' | '9:16';
    };
    const rawPrompt = typeof body.prompt === 'string' ? body.prompt.trim() : '';
    const enhancedPrompt =
      typeof body.enhancedPrompt === 'string' ? body.enhancedPrompt.trim() : '';
    const resolved = resolveMediaAspectRatio(rawPrompt || enhancedPrompt, '16:9');
    const aspectRatio: '16:9' | '9:16' =
      body.aspectRatio === '9:16' || resolved === '9:16' ? '9:16' : '16:9';
    const cleanTopic =
      cleanVideoTopicPrompt(rawPrompt) || rawPrompt || 'Celebrating World Cup victory under stadium fireworks';
    const seed = Date.now();

    try {
      const ai = createGeminiClient();
      const { result: rawJson } = await runWithSilentRetryAndFallback({
        attempts: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        maxRetriesPerModel: 2,
        retryDelayMs: 450,
        execute: async (model) => {
          const response = await withTimeout(
            ai.models.generateContent({
              model,
              contents: `User Video Request: "${rawPrompt || cleanTopic}"${
                enhancedPrompt ? `\nCinematic 4K Direction Prompt: "${enhancedPrompt}"` : ''
              }
Direct a tailored 10-second procedural 60fps scene script strictly matching this exact subject, setting, action, camera movement, lighting, and mood.`,
              config: {
                systemInstruction: buildProceduralDirectorInstruction(),
                responseMimeType: 'application/json',
                ...(model === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
                responseSchema: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    mood: { type: Type.STRING },
                    backdropType: { type: Type.STRING },
                    subjectKind: { type: Type.STRING },
                    subjectCount: { type: Type.INTEGER },
                    particleKind: { type: Type.STRING },
                    cameraMotion: { type: Type.STRING },
                    hasFireworks: { type: Type.BOOLEAN },
                    hasStadiumLights: { type: Type.BOOLEAN },
                    hasRain: { type: Type.BOOLEAN },
                    hasStars: { type: Type.BOOLEAN },
                    hasSpeedLines: { type: Type.BOOLEAN },
                    hasCelestialBody: { type: Type.STRING },
                    palette: {
                      type: Type.OBJECT,
                      properties: {
                        skyTop: { type: Type.STRING },
                        skyBottom: { type: Type.STRING },
                        horizonGlow: { type: Type.STRING },
                        primary: { type: Type.STRING },
                        secondary: { type: Type.STRING },
                        accent: { type: Type.STRING },
                        highlight: { type: Type.STRING },
                        groundTop: { type: Type.STRING },
                        groundBottom: { type: Type.STRING },
                        silhouette: { type: Type.STRING },
                      },
                      required: [
                        'skyTop',
                        'skyBottom',
                        'horizonGlow',
                        'primary',
                        'secondary',
                        'accent',
                        'highlight',
                        'groundTop',
                        'groundBottom',
                        'silhouette',
                      ],
                    },
                    subtitles: {
                      type: Type.ARRAY,
                      items: {
                        type: Type.OBJECT,
                        properties: {
                          startSec: { type: Type.NUMBER },
                          endSec: { type: Type.NUMBER },
                          text: { type: Type.STRING },
                        },
                        required: ['text'],
                      },
                    },
                    narrationScript: { type: Type.STRING },
                  },
                  required: [
                    'title',
                    'mood',
                    'backdropType',
                    'subjectKind',
                    'subjectCount',
                    'particleKind',
                    'cameraMotion',
                    'hasFireworks',
                    'hasStadiumLights',
                    'hasRain',
                    'hasStars',
                    'hasSpeedLines',
                    'hasCelestialBody',
                    'palette',
                    'subtitles',
                    'narrationScript',
                  ],
                },
              },
            }),
            8000,
            'Video scene director',
          );
          const text = (response.text ?? '').trim();
          if (!text) throw new Error('Empty director response');
          return text;
        },
      });
      res.json(parseProceduralVideoScript(rawJson, cleanTopic, seed, aspectRatio));
    } catch {
      res.json(buildFallbackProceduralVideoSpec(cleanTopic, seed, aspectRatio));
    }
  });

  function buildStudyAttachmentParts(attachment?: AttachmentItem | null): Part[] {
    if (!attachment) return [];
    const attParts: Part[] = [];
    if (typeof attachment.textContent === 'string' && attachment.textContent.trim().length > 0) {
      attParts.push({
        text: `[Attached Study Document / Notes: ${attachment.name}]\n${attachment.textContent}`,
      });
    } else if (typeof attachment.base64Data === 'string' && attachment.base64Data.length > 0) {
      const inferredMime =
        attachment.mimeType ||
        (attachment.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/png');
      attParts.push({
        inlineData: {
          mimeType: inferredMime,
          data: attachment.base64Data,
        },
      });
    }
    return attParts;
  }

  function hasValidStudyAttachment(attachment?: AttachmentItem | null): boolean {
    if (!attachment) return false;
    const hasText =
      typeof attachment.textContent === 'string' && attachment.textContent.trim().length > 0;
    const hasBinary =
      typeof attachment.base64Data === 'string' && attachment.base64Data.length > 0;
    return hasText || hasBinary;
  }

  async function generateTextWithResilience(
    ai: GoogleGenAI,
    contents: Content[] | string,
    config: Record<string, unknown>,
  ): Promise<string> {
    const { result } = await runWithSilentRetryAndFallback({
      attempts: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
      maxRetriesPerModel: MAX_SILENT_RETRIES_PER_MODEL,
      retryDelayMs: SILENT_RETRY_DELAY_MS,
      fastFallbackOnQuotaExceeded: true,
      fastFallbackOnTimeout: true,
      execute: async (model) => {
        const response = await withTimeout(
          ai.models.generateContent({
            model,
            contents,
            config: {
              temperature: 0.1,
              ...config,
              ...(model === 'gemini-4-hydrogen'
                ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                : {}),
            },
          }),
          24000,
          'Study text generation',
        );
        const text = (response.text ?? '').trim();
        if (!text) {
          throw new Error('Gemini returned an empty response.');
        }
        return text;
      },
    });
    return result;
  }

  async function generateTextWithSearchResilience(
    ai: GoogleGenAI,
    contents: Content[] | string,
    config: Record<string, unknown>,
  ): Promise<string> {
    try {
      const { result } = await runWithSilentRetryAndFallback({
        attempts: ['gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
        maxRetriesPerModel: MAX_SILENT_RETRIES_PER_MODEL,
        retryDelayMs: SILENT_RETRY_DELAY_MS,
        fastFallbackOnQuotaExceeded: true,
        fastFallbackOnTimeout: true,
        execute: async (model) => {
          const response = await withTimeout(
            ai.models.generateContent({
              model,
              contents,
              config: {
                temperature: 0.1,
                ...config,
                tools: [{ googleSearch: {} }],
                ...(model === 'gemini-4-hydrogen'
                  ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
                  : {}),
              },
            }),
            24000,
            'Study grounded text generation',
          );
          const text = (response.text ?? '').trim();
          if (!text) {
            throw new Error('Gemini returned an empty response.');
          }
          return text;
        },
      });
      return result;
    } catch {
      return generateTextWithResilience(ai, contents, config);
    }
  }

  const verifiedSyllabusCache = new Map<string, VerifiedSyllabusContext>();

  async function fetchStudySyllabusWebReference(
    board: EducationBoard,
    grade: EducationGrade,
    subject: StudySubject,
    topic: string,
  ): Promise<string> {
    if (!topic.trim()) return '';
    try {
      const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
        `${topic} ${subject}`,
      )}&srlimit=2&format=json`;
      const sRes = await fetch(searchUrl, { signal: AbortSignal.timeout(3000) });
      if (!sRes.ok) return '';
      const sJson = (await sRes.json()) as { query?: { search?: Array<{ title: string }> } };
      const title = sJson.query?.search?.[0]?.title;
      if (!title) return '';
      const sumRes = await fetch(
        `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(
          title.replace(/\s+/g, '_'),
        )}`,
        { signal: AbortSignal.timeout(3000) },
      );
      if (!sumRes.ok) return '';
      const sumJson = (await sumRes.json()) as { title?: string; extract?: string };
      if (!sumJson.extract) return '';
      return `Web Reference for ${board} ${grade} ${subject} ("${sumJson.title || title}"): ${sumJson.extract.slice(0, 500)}`;
    } catch {
      return '';
    }
  }

  async function verifyStudySyllabusChapter(
    ai: GoogleGenAI,
    board: EducationBoard,
    grade: EducationGrade,
    subject: StudySubject,
    rawTopic: string,
    verifiedChapterHint?: string,
  ): Promise<VerifiedSyllabusContext> {
    const cleanTopic = normalizeChapterInput(rawTopic);
    const cleanHint = typeof verifiedChapterHint === 'string' ? verifiedChapterHint.trim() : '';
    const cacheKey = `${board}|${grade}|${subject}|${(cleanTopic || cleanHint).toLowerCase()}`;
    const cached = verifiedSyllabusCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    if (!cleanTopic && !cleanHint) {
      return { canonicalChapter: 'Attached Study Material', subtopics: [] };
    }

    const topicToVerify = cleanHint || cleanTopic;
    const verificationInstruction = buildSyllabusVerificationInstruction({
      board,
      grade,
      subject,
    });

    try {
      const webRef = await fetchStudySyllabusWebReference(board, grade, subject, topicToVerify).catch(
        () => '',
      );
      const rawJson = await generateTextWithSearchResilience(
        ai,
        `Verify exact official syllabus chapter & subtopics for:
Board: ${board}
Grade: ${grade}
Subject: ${subject}
Student Input: "${topicToVerify}"
${webRef ? `\nAdditional Reference: ${webRef}` : ''}
Return strictly valid JSON: {"canonicalChapter":"...","subtopics":["..."],"notes":"..."}`,
        {
          systemInstruction: verificationInstruction,
        },
      );
      const parsed = parseSyllabusVerificationPayload(rawJson, topicToVerify);
      verifiedSyllabusCache.set(cacheKey, parsed);
      if (verifiedSyllabusCache.size > 200) {
        const firstKey = verifiedSyllabusCache.keys().next().value;
        if (firstKey) verifiedSyllabusCache.delete(firstKey);
      }
      return parsed;
    } catch {
      return { canonicalChapter: topicToVerify, subtopics: [] };
    }
  }

  app.post('/api/study/generate', async (req: Request, res: Response) => {
    const body = req.body as Partial<StudyGenerateRequest>;
    const board = (body.board || 'CBSE') as EducationBoard;
    const grade = (body.grade || 'Class 10') as EducationGrade;
    const subject = (body.subject || 'General Science') as StudySubject;
    const language = (body.language || 'English') as StudyLanguage;
    const validTabs: StudyTabId[] = [
      'explainer',
      'notes',
      'tricks',
      'practice',
      'guidance',
      'strategy',
    ];
    const requestedTab = body.tab as StudyTabId | undefined;
    const tab: StudyTabId = requestedTab && validTabs.includes(requestedTab) ? requestedTab : 'explainer';
    const topic = normalizeChapterInput(typeof body.topic === 'string' ? body.topic : '');
    const verifiedChapterHint =
      typeof body.verifiedChapterHint === 'string' ? body.verifiedChapterHint.trim() : undefined;
    const attachment = body.attachment;
    const hasUploadedFile = hasValidStudyAttachment(attachment);

    if (!topic && !hasUploadedFile) {
      res.status(400).json({
        error: 'Please enter a chapter or topic name, or attach a textbook/notes photo, PDF, or text file.',
      });
      return;
    }

    try {
      const ai = createGeminiClient();
      const verifiedSyllabusContext =
        !hasUploadedFile && topic
          ? await verifyStudySyllabusChapter(ai, board, grade, subject, topic, verifiedChapterHint)
          : undefined;

      const systemInstruction = buildStudySystemInstruction({
        board,
        grade,
        subject,
        language,
        tab,
        verifiedSyllabusContext,
        hasUploadedFile,
        uploadedFileName: attachment?.name,
      });

      const parts: Part[] = hasUploadedFile ? buildStudyAttachmentParts(attachment) : [];

      const resolvedChapterTitle = hasUploadedFile
        ? topic
          ? `${attachment?.name || 'Uploaded Notes'} (${topic})`
          : attachment?.name || 'Uploaded Study File'
        : verifiedSyllabusContext?.canonicalChapter || topic;

      if (hasUploadedFile) {
        const focusNote = topic
          ? `\nStudent Focus Filter Inside This Uploaded File: "${topic}" (cover concepts from the uploaded file relevant to this focus; if not explicitly isolated, cover the uploaded file's core material accurately).`
          : '';
        parts.push({
          text: `Attached Source File: "${attachment?.name || 'Uploaded Material'}"${focusNote}
Target Level & Style -> Board/Curriculum: ${board} | Grade/Level: ${grade} | Subject: ${subject} | Explanation Language: ${language}
STRICT FILE-LOCK PROTOCOL:
1. Extract 100% of the text, chapter headings, tables, definitions, and formulas from this uploaded file first.
2. Generate complete, well-formatted ${tab} content matching the EXACT facts, terminology, values, and definitions inside this uploaded file ONLY. Zero outside unrelated topics or extra filler.
3. Verify every Math/Physics/Chemistry calculation step-by-step internally so numbers and units are 100% error-free, strictly in ${language} for ${grade}.`,
        });
      } else {
        const topicLine = `Verified Chapter / Topic: ${resolvedChapterTitle}${
          topic && topic.toLowerCase() !== resolvedChapterTitle.toLowerCase()
            ? ` (Student entered: "${topic}")`
            : ''
        }`;
        parts.push({
          text: `${topicLine}
Board / Curriculum: ${board} | Grade / Level: ${grade} | Subject / Stream: ${subject} | Explanation Language: ${language}
EXACT USER INTENT LOCK & GOOGLE SEARCH SYLLABUS ALIGNMENT:
1. Trigger Google Search grounding first to verify facts and confirm the exact latest NCERT/${board} syllabus table of contents for ${grade} ${subject} — "${resolvedChapterTitle}".
2. Deliver ONLY what the student selected and asked for with zero unrequested topics or guesswork.
3. Internally verify every Math, Physics, or Chemistry step, unit, and final numerical answer so calculations are 100% error-free, formatted cleanly in ${language}.`,
        });
      }

      if (tab === 'practice') {
        const baseMarkdownSystemInstruction = buildStudySystemInstruction({
          board,
          grade,
          subject,
          language,
          tab: 'explainer',
          verifiedSyllabusContext,
          hasUploadedFile,
          uploadedFileName: attachment?.name,
        }).replace(
          'Tab Mode: Easy Chapter Explainer.',
          'Tab Mode: Practice Questions & Model Answers (Markdown ONLY — do NOT output JSON).',
        );

        const markdownQuestionsParts: Part[] = [
          ...parts,
          {
            text: `Format output strictly as clean, high-yield Markdown (NOT JSON). Include 5 curated exam questions with crisp, complete model answers:
- 2 Short Answer Questions (2–3 marks style)
- 1 Long Answer Question (5 marks style)
- 2 **Step-by-Step Solved Numericals / Worked Examples** (where applicable for this subject/material; otherwise 2 additional high-yield application questions)
Use bullet points, **bold key terms**, and clean Unicode math symbols (×, ÷, √, ², π, CO₂, H₂O) in ${language}, ending with a single one-line topic-specific tip.`,
          },
        ];

        const webRef = !hasUploadedFile && topic
          ? await fetchStudySyllabusWebReference(board, grade, subject, resolvedChapterTitle || topic).catch(() => '')
          : '';

        const quizSourceParts: Part[] = hasUploadedFile
          ? [
              ...buildStudyAttachmentParts(attachment),
              {
                text: `Create EXACTLY 5 multiple-choice questions in ${language} (${grade}, ${board}) strictly testing ONLY facts, definitions, formulas, and concepts inside "${attachment?.name || 'Uploaded Material'}". Return ONLY valid JSON matching {"quiz": [...]}.`,
              },
            ]
          : [
              {
                text: `Create EXACTLY 5 accurate multiple-choice questions in ${language} strictly from "${resolvedChapterTitle}" (${board}, ${grade}, ${subject}).
${verifiedSyllabusContext?.subtopics?.length ? `Verified Subtopics: ${verifiedSyllabusContext.subtopics.join(' | ')}` : ''}
${webRef ? `Reference: ${webRef}` : ''}
Each MCQ must have 4 distinct options, 0-based correctIndex (0-3), and a concise explanation. Return ONLY valid JSON matching {"quiz": [...]}.`,
              },
            ];

        const quizInstruction = `You are Vortex Study Hub Quiz Engine (${board}, ${grade}, ${subject}).
Output strictly valid JSON matching {"quiz": [...]} in ${language}.
${hasUploadedFile ? `Strictly test ONLY content inside "${attachment?.name || 'Uploaded Material'}" with zero outside unrelated topics.` : `Strictly test official syllabus facts for "${resolvedChapterTitle}" with zero inaccuracies.`}`;

        const [questionsMarkdownResult, quizJsonResult] = await Promise.allSettled([
          hasUploadedFile
            ? generateTextWithResilience(ai, [{ role: 'user', parts: markdownQuestionsParts }], {
                systemInstruction: baseMarkdownSystemInstruction,
              })
            : generateTextWithSearchResilience(ai, [{ role: 'user', parts: markdownQuestionsParts }], {
                systemInstruction: baseMarkdownSystemInstruction,
              }),
          generateTextWithResilience(ai, [{ role: 'user', parts: quizSourceParts }], {
            systemInstruction: quizInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                quiz: {
                  type: Type.ARRAY,
                  description: 'Exactly 5 multiple-choice questions for interactive practice.',
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      question: { type: Type.STRING },
                      options: {
                        type: Type.ARRAY,
                        items: { type: Type.STRING },
                      },
                      correctIndex: { type: Type.INTEGER },
                      explanation: { type: Type.STRING },
                    },
                    required: ['question', 'options', 'correctIndex', 'explanation'],
                  },
                },
              },
              required: ['quiz'],
            },
          }),
        ]);

        const questionsMd =
          questionsMarkdownResult.status === 'fulfilled' ? questionsMarkdownResult.value : '';
        let parsedQuiz: ReturnType<typeof parseStudyQuizPayload>['quiz'] = [];
        if (quizJsonResult.status === 'fulfilled') {
          try {
            const parsed = parseStudyQuizPayload(quizJsonResult.value);
            parsedQuiz = parsed.quiz;
          } catch {
            parsedQuiz = [];
          }
        }

        if (!questionsMd && parsedQuiz.length === 0) {
          throw (
            (questionsMarkdownResult.status === 'rejected' && questionsMarkdownResult.reason) ||
            (quizJsonResult.status === 'rejected' && quizJsonResult.reason) ||
            new Error('Could not generate practice questions right now.')
          );
        }

        res.json({
          content: questionsMd || '### Interactive Practice Quiz\n\nTest your understanding with the quiz below!',
          quiz: parsedQuiz,
          verifiedChapter: resolvedChapterTitle || undefined,
        });
        return;
      }

      const contents: Content[] = [{ role: 'user', parts }];
      const content = hasUploadedFile
        ? await generateTextWithResilience(ai, contents, { systemInstruction })
        : await generateTextWithSearchResilience(ai, contents, { systemInstruction });

      res.json({
        content,
        verifiedChapter: resolvedChapterTitle || undefined,
      });
    } catch (err) {
      const parsed = parseApiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/study/flashcards', async (req: Request, res: Response) => {
    const body = req.body as Partial<StudyGenerateRequest>;
    const board = (body.board || 'CBSE') as EducationBoard;
    const grade = (body.grade || 'Class 10') as EducationGrade;
    const subject = (body.subject || 'General Science') as StudySubject;
    const language = (body.language || 'English') as StudyLanguage;
    const topic = normalizeChapterInput(typeof body.topic === 'string' ? body.topic : '');
    const verifiedChapterHint =
      typeof body.verifiedChapterHint === 'string' ? body.verifiedChapterHint.trim() : undefined;
    const attachment = body.attachment;
    const hasUploadedFile = hasValidStudyAttachment(attachment);

    if (!topic && !verifiedChapterHint && !hasUploadedFile) {
      res.status(400).json({ error: 'Enter a chapter or attach a study file first to generate flashcards.' });
      return;
    }

    try {
      const ai = createGeminiClient();
      const verified = hasUploadedFile
        ? {
            canonicalChapter: topic ? `${attachment?.name || 'Uploaded Notes'} (${topic})` : attachment?.name || 'Uploaded Study File',
            subtopics: [] as string[],
          }
        : await verifyStudySyllabusChapter(
            ai,
            board,
            grade,
            subject,
            topic || verifiedChapterHint || '',
            verifiedChapterHint,
          );

      const instruction = buildStudyFlashcardsInstruction({
        board,
        grade,
        subject,
        language,
        verifiedChapter: verified.canonicalChapter,
        hasUploadedFile,
        uploadedFileName: attachment?.name,
      });

      const promptText = hasUploadedFile
        ? `Create 6 to 8 interactive flip flashcards in ${language} (${grade}, ${board}) STRICTLY based on the uploaded file "${attachment?.name || 'Attached Study Material'}". Do not mix outside unrelated topics.`
        : `Create 6 to 8 interactive flip flashcards in ${language} for "${verified.canonicalChapter}" (${board}, ${grade}, ${subject}). Subtopics: ${verified.subtopics.join(', ') || 'Core syllabus topics'}.`;

      const contents: Content[] | string = hasUploadedFile
        ? [{ role: 'user', parts: [...buildStudyAttachmentParts(attachment), { text: promptText }] }]
        : promptText;

      const rawJson = await generateTextWithResilience(ai, contents, {
        systemInstruction: instruction,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            flashcards: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  front: { type: Type.STRING },
                  back: { type: Type.STRING },
                  hint: { type: Type.STRING },
                },
                required: ['front', 'back'],
              },
            },
          },
          required: ['flashcards'],
        },
      });

      const flashcards = parseStudyFlashcardsPayload(rawJson);
      res.json({
        verifiedChapter: verified.canonicalChapter,
        flashcards,
      });
    } catch (err) {
      const parsed = parseApiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/study/doubt', async (req: Request, res: Response) => {
    const body = req.body as Partial<StudyGenerateRequest> & { question?: string };
    const board = (body.board || 'CBSE') as EducationBoard;
    const grade = (body.grade || 'Class 10') as EducationGrade;
    const subject = (body.subject || 'General Science') as StudySubject;
    const language = (body.language || 'English') as StudyLanguage;
    const topic = normalizeChapterInput(typeof body.topic === 'string' ? body.topic : '');
    const question = normalizeChapterInput(typeof body.question === 'string' ? body.question : '');
    const verifiedChapterHint =
      typeof body.verifiedChapterHint === 'string' ? body.verifiedChapterHint.trim() : undefined;
    const attachment = body.attachment;
    const hasUploadedFile = hasValidStudyAttachment(attachment);

    if (!question) {
      res.status(400).json({ error: 'Please type your doubt or question first.' });
      return;
    }

    try {
      const ai = createGeminiClient();
      const targetTopic = topic || verifiedChapterHint || question;
      const verified = hasUploadedFile
        ? {
            canonicalChapter: topic ? `${attachment?.name || 'Uploaded Notes'} (${topic})` : attachment?.name || 'Uploaded Study File',
            subtopics: [] as string[],
          }
        : await verifyStudySyllabusChapter(
            ai,
            board,
            grade,
            subject,
            targetTopic,
            verifiedChapterHint,
          );

      const systemInstruction = buildStudyDoubtSystemInstruction({
        board,
        grade,
        subject,
        language,
        verifiedChapter: verified.canonicalChapter,
        hasUploadedFile,
        uploadedFileName: attachment?.name,
      });

      const doubtPrompt = hasUploadedFile
        ? `Attached Source File: "${attachment?.name || 'Uploaded Material'}"\nBoard: ${board} | Grade: ${grade} | Subject: ${subject}\nStudent Doubt: "${question}"\nAnswer strictly from the attached file in ${language}. Include step-by-step working if formulas or numericals appear.`
        : `Verified Chapter: ${verified.canonicalChapter} (${board}, ${grade}, ${subject})
Student Doubt: "${question}"
Answer clearly and completely in ${language}. Include step-by-step working if numerical or conceptual proof is involved.`;

      const contents: Content[] | string = hasUploadedFile
        ? [{ role: 'user', parts: [...buildStudyAttachmentParts(attachment), { text: doubtPrompt }] }]
        : doubtPrompt;

      const answer = hasUploadedFile
        ? await generateTextWithResilience(ai, contents, { systemInstruction })
        : await generateTextWithSearchResilience(ai, contents, { systemInstruction });

      res.json({
        verifiedChapter: verified.canonicalChapter,
        answer,
      });
    } catch (err) {
      const parsed = parseApiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  app.post('/api/study/routine', async (req: Request, res: Response) => {
    const body = req.body as {
      board?: EducationBoard;
      grade?: EducationGrade;
      dailyHours?: number;
      subjects?: string;
      goal?: string;
      language?: StudyLanguage;
    };

    const board = body.board || 'CBSE';
    const grade = body.grade || 'Class 10';
    const rawHours = Number(body.dailyHours ?? 4);
    const dailyHours = Number.isFinite(rawHours) ? Math.min(Math.max(rawHours, 0.5), 16) : 4;
    const subjects =
      typeof body.subjects === 'string' && body.subjects.trim()
        ? body.subjects.trim()
        : 'Mathematics, Science, English, Revision';
    const goal =
      typeof body.goal === 'string' && body.goal.trim()
        ? body.goal.trim()
        : 'Master core chapters with stress-free daily revision';
    const language = body.language || 'English';

    const routineInstruction = `You are Vortex Study Hub's smart academic timetable architect.
Build a realistic, balanced, low-stress daily study routine tailored for a ${grade} (${board}) student.
Respond strictly in ${language} inside valid JSON matching the schema.
Rules:
- Total study blocks must realistically fit ${dailyHours} study hours per day, spaced with short 10-15 min refreshing breaks and a dedicated active-recall revision slot.
- Never overload without breaks. Keep each item clear, encouraging, and actionable.
- Set each item's "type" strictly to "study", "break", or "revision".`;

    try {
      const ai = createGeminiClient();
      const rawJson = await generateTextWithResilience(
        ai,
        `Create a daily timetable for ${dailyHours} hours/day.
Subjects: ${subjects}
Goal: ${goal}
Board & Level: ${board} — ${grade}`,
        {
          systemInstruction: routineInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              summary: { type: Type.STRING },
              items: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    timeSlot: { type: Type.STRING },
                    durationLabel: { type: Type.STRING },
                    subject: { type: Type.STRING },
                    activity: { type: Type.STRING },
                    type: { type: Type.STRING },
                  },
                  required: ['timeSlot', 'durationLabel', 'subject', 'activity', 'type'],
                },
              },
            },
            required: ['title', 'summary', 'items'],
          },
        },
      );

      const parsed = parseStudyRoutinePayload(rawJson);
      res.json(parsed);
    } catch (err) {
      const parsed = parseApiError(err);
      res.status(parsed.status).json({ error: parsed.message });
    }
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const httpServer = http.createServer(app);
  const liveWss = new WebSocketServer({ server: httpServer, path: '/api/live' });
  attachVortexLiveServer(liveWss);

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Vortex server listening on http://localhost:${PORT}`);
  });
}

startServer();
