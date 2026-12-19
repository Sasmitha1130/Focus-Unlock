import fs from 'fs';
import path from 'path';
import { env } from '../config/env.js';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';

export type ExtractionMethod =
  | 'pdf-parse'
  | 'mammoth'
  | 'utf8-text'
  | 'none-ocr-needed'
  | 'none-unsupported'
  | 'none-error';

export interface EvidenceEvalResult {
  mode: 'AI' | 'DEMO';
  status: 'VERIFIED' | 'PARTIALLY_VERIFIED' | 'REJECTED' | 'MANUAL_REVIEW_REQUIRED';
  score: number;
  feedback: string;
  extractionMethod: ExtractionMethod;
  extractedChars: number;
  missingRequirements: string[];
  suggestions: string[];
  rejectionReason: string | null;
}

export interface AssistantReply {
  mode: 'AI' | 'DEMO';
  reply: string;
  suggestedTask?: {
    title: string;
    subjectName: string;
    category: string;
    priority: 'high' | 'medium' | 'low';
    difficulty: 'easy' | 'medium' | 'hard';
    estimatedMinutes: number;
  };
  suggestedBlock?: {
    title: string;
    subjectName: string;
    startTime: string;
    endTime: string;
    plannedMinutes: number;
  };
}

export function isLiveAiConfigured(): boolean {
  return Boolean(
    env.openAiApiKey &&
      env.openAiApiKey.trim().length > 10 &&
      env.aiProvider !== 'demo'
  );
}

const STOP_WORDS = new Set([
  'this', 'that', 'with', 'from', 'have', 'your', 'will', 'should', 'must',
  'into', 'about', 'their', 'there', 'which', 'what', 'when', 'where', 'were',
  'been', 'being', 'also', 'each', 'such', 'than', 'then', 'them', 'they',
  'these', 'those', 'some', 'more', 'most', 'only', 'over', 'very', 'just',
  'like', 'make', 'made', 'both', 'does', 'done', 'need', 'needs', 'using',
  'used', 'uses', 'well', 'good', 'clear', 'clearly', 'least', 'cover',
  'covers', 'covered', 'including', 'include', 'included', 'includes',
  'required', 'require', 'requires', 'sections', 'section', 'parts', 'part',
  'complete', 'completed', 'showing', 'show', 'shown', 'all', 'any', 'and',
  'the', 'for', 'are', 'was', 'you', 'has', 'had', 'not', 'but', 'can',
]);

// Generic submission-format words that say nothing about academic subject content.
const BOILERPLATE_WORDS = new Set([
  'upload', 'uploaded', 'screenshot', 'screenshots', 'image', 'images',
  'photo', 'photos', 'picture', 'file', 'files', 'document', 'documents',
  'pdf', 'docx', 'doc', 'txt', 'note', 'notes', 'summary', 'submit',
  'submitted', 'submission', 'handwritten', 'written', 'page', 'pages',
  'sheet', 'sheets', 'record', 'records', 'report', 'assignment', 'task',
  'link', 'links', 'repo', 'repository', 'export', 'exported', 'attach',
  'attached', 'readable', 'proof', 'evidence', 'criteria', 'evaluation',
  'practice', 'work', 'draft', 'final', 'source', 'implementation',
  'poster', 'content', 'slides', 'slide', 'deck', 'ppt', 'pptx', 'presentation',
]);

function extractCriteriaKeywords(criteriaText: string): string[] {
  const tokens = criteriaText.toLowerCase().match(/[a-z0-9]{3,}/g) || [];
  const filtered = tokens.filter(
    (w) => !STOP_WORDS.has(w) && !BOILERPLATE_WORDS.has(w) && !/^\d+$/.test(w)
  );
  return [...new Set(filtered)];
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function containsWholeWord(haystack: string, word: string): boolean {
  const rx = new RegExp(`\\b${escapeRegex(word)}\\b`, 'i');
  return rx.test(haystack);
}

export async function extractDocumentText(params: {
  filePath: string;
  fileName: string;
  mimeType: string;
}): Promise<{ text: string; method: ExtractionMethod; warning?: string }> {
  if (!fs.existsSync(params.filePath)) {
    return {
      text: '',
      method: 'none-error',
      warning: 'Uploaded file could not be read from server storage.',
    };
  }

  const ext = path.extname(params.fileName).toLowerCase();
  const isImage =
    params.mimeType.startsWith('image/') ||
    ['.png', '.jpg', '.jpeg', '.webp'].includes(ext);
  const isTextLike =
    params.mimeType.startsWith('text/') ||
    ['.txt', '.md', '.py', '.js', '.ts', '.tsx', '.jsx', '.json', '.csv', '.sql', '.java', '.cpp', '.c', '.html', '.css'].includes(ext);

  if (isImage) {
    return {
      text: '',
      method: 'none-ocr-needed',
      warning: 'Image file detected. OCR / visual inspection is not active without an AI vision provider or local OCR engine.',
    };
  }

  if (ext === '.doc') {
    return {
      text: '',
      method: 'none-unsupported',
      warning: 'Legacy binary .doc format cannot be parsed locally. Save as .docx or .pdf for automatic text extraction.',
    };
  }

  if (ext === '.zip') {
    return {
      text: '',
      method: 'none-unsupported',
      warning: 'Archive (.zip) inspection is not enabled for security reasons; upload readable source or document files or request manual review.',
    };
  }

  try {
    if (ext === '.docx') {
      const result = await mammoth.extractRawText({ path: params.filePath });
      return { text: result.value.slice(0, 20000), method: 'mammoth' };
    }

    if (ext === '.pdf') {
      const pdfBuffer = new Uint8Array(fs.readFileSync(params.filePath));
      if (pdfBuffer.byteLength === 0) {
        return { text: '', method: 'pdf-parse', warning: 'PDF file is empty (0 bytes).' };
      }
      const parser = new PDFParse({ data: pdfBuffer });
      try {
        const result = await parser.getText();
        const extracted = result.text.slice(0, 20000);
        if (extracted.replace(/\s+/g, '').length < 15) {
          return {
            text: extracted,
            method: 'none-ocr-needed',
            warning: 'PDF appears to be scanned or image-only (no selectable text extracted).',
          };
        }
        return { text: extracted, method: 'pdf-parse' };
      } finally {
        await parser.destroy();
      }
    }

    if (isTextLike) {
      const text = fs.readFileSync(params.filePath, 'utf-8').slice(0, 20000);
      return { text, method: 'utf8-text' };
    }
  } catch (error) {
    console.error('Evidence text extraction failed:', error);
    return {
      text: '',
      method: 'none-error',
      warning: 'Document could not be parsed (file may be corrupted, password-protected, or malformed).',
    };
  }

  return {
    text: '',
    method: 'none-unsupported',
    warning: `File type "${ext || params.mimeType}" does not support local text extraction.`,
  };
}

async function callOpenAiJson(systemPrompt: string, userPrompt: string): Promise<string | null> {
  if (!isLiveAiConfigured()) return null;

  try {
    const res = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.openAiApiKey}`,
      },
      body: JSON.stringify({
        model: env.openAiModel,
        temperature: 0.2,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });

    if (!res.ok) return null;
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content ?? null;
  } catch {
    return null;
  }
}

export async function evaluateTaskEvidence(params: {
  taskTitle: string;
  taskDescription?: string;
  taskCategory: string;
  requiredEvidence: string;
  evaluationCriteria: string;
  fileName: string;
  filePath: string;
  mimeType: string;
  fileSize: number;
  description: string;
}): Promise<EvidenceEvalResult> {
  const extraction = await extractDocumentText({
    filePath: params.filePath,
    fileName: params.fileName,
    mimeType: params.mimeType,
  });

  const extractedText = extraction.text.trim();
  const extractedChars = extractedText.replace(/\s+/g, ' ').length;

  // Reject truly empty files immediately before calling AI or keyword matching.
  if (params.fileSize === 0) {
    return {
      mode: 'DEMO',
      status: 'REJECTED',
      score: 0,
      extractionMethod: extraction.method,
      extractedChars: 0,
      feedback:
        '[Rule-Based Demo Evaluation] The uploaded file is empty (0 bytes) and contains no evidence.',
      missingRequirements: [
        params.requiredEvidence?.trim()
          ? `Valid file matching required evidence: ${params.requiredEvidence}`
          : 'A non-empty submission file showing completed work',
      ],
      suggestions: ['Upload a valid, non-empty PDF, DOCX, text/code file, or image.'],
      rejectionReason: 'Uploaded file is empty (0 bytes).',
    };
  }

  // Try live LLM when API key is configured
  if (isLiveAiConfigured()) {
    const prompt = `Evaluate this student submission strictly and return JSON with keys: status (VERIFIED | PARTIALLY_VERIFIED | REJECTED | MANUAL_REVIEW_REQUIRED), score (0-100), feedback, missingRequirements (string[]), suggestions (string[]), rejectionReason (string|null).
Task: ${params.taskTitle} (${params.taskCategory})
Description: ${params.taskDescription || 'None provided'}
Required Evidence: ${params.requiredEvidence || 'None specified'}
Evaluation Criteria: ${params.evaluationCriteria || 'None specified'}
File: ${params.fileName} (${params.mimeType}, ${params.fileSize} bytes, extraction: ${extraction.method}, ${extractedChars} chars)
Student Explanation: ${params.description || 'None provided'}
Extracted Text Preview: ${extractedText.slice(0, 8000) || '[no extractable text]'}`;

    const raw = await callOpenAiJson(
      'You are a strict academic evidence verifier for Focus Unlock. Respond with valid JSON only.',
      prompt
    );
    if (raw) {
      try {
        const cleaned = raw.replace(/```json|```/g, '').trim();
        const parsed = JSON.parse(cleaned) as Partial<EvidenceEvalResult>;
        const ALLOWED_STATUSES: Array<EvidenceEvalResult['status']> = [
          'VERIFIED',
          'PARTIALLY_VERIFIED',
          'REJECTED',
          'MANUAL_REVIEW_REQUIRED',
        ];
        if (
          parsed.status &&
          ALLOWED_STATUSES.includes(parsed.status) &&
          typeof parsed.score === 'number' &&
          parsed.feedback
        ) {
          return {
            mode: 'AI',
            status: parsed.status,
            score: Math.max(0, Math.min(100, Math.round(parsed.score))),
            extractionMethod: extraction.method,
            extractedChars,
            feedback: parsed.feedback,
            missingRequirements: parsed.missingRequirements ?? [],
            suggestions: parsed.suggestions ?? [],
            rejectionReason: parsed.rejectionReason ?? null,
          };
        }
      } catch {
        // Fall through honestly to Rule-Based Demo Evaluation
      }
    }
  }

  // ------------------------------------------------------------------
  // Honest Rule-Based Demo Evaluation (NO AI claim, NO filename/desc gaming)
  // ------------------------------------------------------------------

  // If the file is an image, scanned/image-only PDF, legacy .doc, or unreadable binary:
  if (extraction.method === 'none-ocr-needed' || extraction.method === 'none-unsupported' || extraction.method === 'none-error') {
    return {
      mode: 'DEMO',
      status: 'MANUAL_REVIEW_REQUIRED',
      score: 0,
      extractionMethod: extraction.method,
      extractedChars,
      feedback: `[Rule-Based Demo Evaluation] ${extraction.warning ?? 'No readable text could be extracted from this file.'} Automatic rule-based keyword checking cannot inspect scanned pages, images, or unreadable files.`,
      missingRequirements: [
        'Selectable/readable text content, OR manual verification by a peer/teacher reviewer',
      ],
      suggestions: [
        'For handwritten notes or scanned PDFs, request peer or teacher manual review.',
        'If this is a typed document, export it as a searchable PDF, DOCX, TXT, or Markdown file and resubmit.',
      ],
      rejectionReason: null,
    };
  }

  // Text-extractable files with empty or near-empty content are rejected.
  if (extractedChars < 15) {
    return {
      mode: 'DEMO',
      status: 'REJECTED',
      score: 0,
      extractionMethod: extraction.method,
      extractedChars,
      feedback:
        '[Rule-Based Demo Evaluation] The document contained almost no extractable text (fewer than 15 characters).',
      missingRequirements: ['Substantive readable content demonstrating completed work'],
      suggestions: [
        'Verify the file is not blank before uploading.',
        'Include completed notes, code, observations, or answers in the document.',
      ],
      rejectionReason: 'Document contains insufficient readable text to serve as task evidence.',
    };
  }

  // Extract meaningful domain keywords from task criteria/description/title.
  // NOTE: Filename and student explanation length are intentionally NOT scored.
  const criteriaSource = [params.evaluationCriteria, params.requiredEvidence]
    .filter((s) => s && s.trim().length > 0)
    .join(' ');
  const criteriaKeywords = extractCriteriaKeywords(criteriaSource);

  // Also extract domain context from task title + description to check topic relevance.
  const taskContextKeywords = extractCriteriaKeywords(
    [params.taskTitle, params.taskDescription || ''].join(' ')
  );

  const hasConfiguredCriteria = criteriaKeywords.length > 0;

  if (!hasConfiguredCriteria && taskContextKeywords.length === 0) {
    return {
      mode: 'DEMO',
      status: 'MANUAL_REVIEW_REQUIRED',
      score: 0,
      extractionMethod: extraction.method,
      extractedChars,
      feedback:
        '[Rule-Based Demo Evaluation] Extracted readable text successfully, but this task has no evaluation criteria or descriptive keywords configured. Cannot automatically claim requirements are satisfied.',
      missingRequirements: [
        'Configure evaluation criteria on the task, OR request peer/teacher manual review',
      ],
      suggestions: [
        'Edit the task to specify concrete evaluation criteria and required topics, then re-evaluate.',
        'Or request manual review from a friend or teacher.',
      ],
      rejectionReason: null,
    };
  }

  if (!hasConfiguredCriteria) {
    const contextMatched = taskContextKeywords.filter((k) =>
      containsWholeWord(extractedText, k)
    );
    const contextRatio = contextMatched.length / taskContextKeywords.length;
    return {
      mode: 'DEMO',
      status: contextRatio === 0 ? 'REJECTED' : 'MANUAL_REVIEW_REQUIRED',
      score: contextRatio === 0 ? 10 : Math.min(55, Math.round(contextRatio * 55)),
      extractionMethod: extraction.method,
      extractedChars,
      feedback: `[Rule-Based Demo Evaluation] No explicit evaluation criteria were configured for this task. Extracted ${extractedChars} characters via ${extraction.method} and matched ${contextMatched.length} of ${taskContextKeywords.length} task-title/description keywords (${contextMatched.join(', ') || 'none'}). Manual review is required because criteria were not configured.`,
      missingRequirements: [
        'Explicit evaluation criteria not configured on this task',
        ...(contextRatio === 0
          ? [`Document does not reference expected task topics: ${taskContextKeywords.slice(0, 6).join(', ')}`]
          : []),
      ],
      suggestions: [
        'Add specific evaluation criteria to the task settings for stricter keyword checks.',
        'Request peer or teacher manual review to verify academic correctness.',
      ],
      rejectionReason:
        contextRatio === 0
          ? 'Uploaded document appears unrelated to the task title/description.'
          : null,
    };
  }

  // Evaluate against configured evaluation criteria keywords using whole-word matching
  const matchedKeywords = criteriaKeywords.filter((k) =>
    containsWholeWord(extractedText, k)
  );
  const missingKeywords = criteriaKeywords.filter(
    (k) => !containsWholeWord(extractedText, k)
  );

  // Check secondary topic relevance from title/description too
  const matchedContext = taskContextKeywords.filter((k) =>
    containsWholeWord(extractedText, k)
  );
  const contextRatio =
    taskContextKeywords.length > 0
      ? matchedContext.length / taskContextKeywords.length
      : 1;

  const criteriaRatio = matchedKeywords.length / criteriaKeywords.length;

  // Strongly reject completely unrelated documents (0 criteria match AND weak context match)
  if (matchedKeywords.length === 0 && contextRatio < 0.35) {
    return {
      mode: 'DEMO',
      status: 'REJECTED',
      score: Math.round(criteriaRatio * 100),
      extractionMethod: extraction.method,
      extractedChars,
      feedback: `[Rule-Based Demo Evaluation] Extracted ${extractedChars} characters via ${extraction.method}, but matched 0 of ${criteriaKeywords.length} configured criteria keywords and almost none of the task topic terms. This file appears unrelated to "${params.taskTitle}".`,
      missingRequirements: [
        `Missing configured criteria keywords: ${missingKeywords.slice(0, 10).join(', ')}`,
      ],
      suggestions: [
        'Upload the correct file belonging to this task.',
        'Check the task’s Required Evidence and Evaluation Criteria before resubmitting.',
      ],
      rejectionReason:
        'Extracted document text matched 0 configured evaluation criteria keywords and appears unrelated.',
    };
  }

  // Score depends strictly on keyword coverage + topic relevance (no filename/description length boost!)
  const rawScore = Math.round(criteriaRatio * 80 + contextRatio * 20);
  const score = Math.max(5, Math.min(100, rawScore));

  // Strict thresholds: VERIFIED requires >= 80% criteria keyword coverage AND readable substance (>= 50 chars).
  // Never mark a file PARTIALLY_VERIFIED if ZERO configured criteria keywords matched.
  let status: EvidenceEvalResult['status'];
  if (criteriaRatio >= 0.8 && extractedChars >= 50) {
    status = 'VERIFIED';
  } else if (matchedKeywords.length > 0 && (criteriaRatio >= 0.4 || contextRatio >= 0.4)) {
    status = 'PARTIALLY_VERIFIED';
  } else {
    status = 'MANUAL_REVIEW_REQUIRED';
  }

  const missingRequirements = missingKeywords.length
    ? [`Criteria keywords not found in document text: ${missingKeywords.slice(0, 10).join(', ')}`]
    : [];

  return {
    mode: 'DEMO',
    status,
    score,
    extractionMethod: extraction.method,
    extractedChars,
    feedback: `[Rule-Based Demo Evaluation — NOT an AI academic review] Extracted ${extractedChars} chars via ${extraction.method}. Matched ${matchedKeywords.length}/${criteriaKeywords.length} criteria keywords (${matchedKeywords.slice(0, 8).join(', ') || 'none'}) and ${matchedContext.length}/${taskContextKeywords.length} task-topic keywords. Keyword matching cannot verify academic correctness or quality.`,
    missingRequirements,
    suggestions: [
      ...(missingKeywords.length > 0
        ? [`Verify your submission addresses: ${missingKeywords.slice(0, 6).join(', ')}.`]
        : []),
      'Request peer or teacher manual review for genuine academic correctness verification.',
      'This local rule-based evaluator runs completely free with zero paid API keys.',
    ],
    rejectionReason: null,
  };
}

export async function generateAssistantResponse(params: {
  message: string;
  studentName: string;
  pendingTasks: Array<{
    title: string;
    subjectName: string;
    priority: string;
    difficulty?: string;
    estimatedMinutes: number;
    deadline: Date;
  }>;
  weightedCompletion: number;
  dailyTarget: number;
  remainingMinutes?: number;
}): Promise<AssistantReply> {
  if (isLiveAiConfigured()) {
    const context = `Student: ${params.studentName}
Progress: ${params.weightedCompletion}% / ${params.dailyTarget}%
Pending tasks: ${params.pendingTasks
      .slice(0, 6)
      .map((t) => `${t.title} (${t.subjectName}, ${t.priority}, ${t.estimatedMinutes}m)`)
      .join('; ')}`;

    const raw = await callOpenAiJson(
      'You are Focus Unlock AI Study Assistant. Be concise, encouraging, practical for college students, and suggest concrete next steps.',
      `${context}\n\nStudent question: ${params.message}`
    );
    if (raw) {
      return { mode: 'AI', reply: raw };
    }
  }

  const lower = params.message.toLowerCase();
  const now = new Date();
  const overdue = params.pendingTasks.filter((t) => t.deadline < now);
  const topTask = overdue[0] || params.pendingTasks[0];

  if (lower.includes('plan') || lower.includes('schedule') || lower.includes('today')) {
    return {
      mode: 'DEMO',
      reply: topTask
        ? `[Demo Rule-Based Assistant] You are at ${params.weightedCompletion}% verified progress toward your ${params.dailyTarget}% target.${overdue.length > 0 ? ` You have ${overdue.length} overdue task(s).` : ''} Start with "${topTask.title}" (${topTask.estimatedMinutes}m, ${topTask.priority} priority), then take a 10-minute recharge break. Use the button below to add this block directly to Smart Planner.`
        : `[Demo Rule-Based Assistant] You have no pending tasks right now! Create a revision goal or practice set to maintain your study streak.`,
      suggestedBlock: topTask
        ? {
            title: `Focus: ${topTask.title}`,
            subjectName: topTask.subjectName,
            startTime: '16:00',
            endTime: '16:45',
            plannedMinutes: Math.min(60, Math.max(25, topTask.estimatedMinutes)),
          }
        : undefined,
    };
  }

  if (lower.includes('break down') || lower.includes('subtask') || lower.includes('procrastinat') || lower.includes('start')) {
    return {
      mode: 'DEMO',
      reply: `[Demo Rule-Based Assistant] To beat procrastination, start with a low-friction 20-minute outline sprint on "${topTask?.title ?? 'your next assignment'}": open the prompt, list 3 concrete deliverables, and draft section 1 so you have real evidence to build upon.`,
      suggestedTask: {
        title: `20-Min Starter Sprint: ${topTask?.subjectName || 'Study Skills'}`,
        subjectName: topTask?.subjectName || 'Study Skills',
        category: 'personal_goal',
        priority: 'medium',
        difficulty: 'easy',
        estimatedMinutes: 20,
      },
    };
  }

  if (lower.includes('unlock') || lower.includes('entertainment') || lower.includes('progress') || lower.includes('target')) {
    const gap = Math.max(0, params.dailyTarget - params.weightedCompletion);
    return {
      mode: 'DEMO',
      reply:
        gap === 0
          ? `[Demo Rule-Based Assistant] Your entertainment gate is UNLOCKED (${params.weightedCompletion}% verified >= ${params.dailyTarget}% target). You have ${params.remainingMinutes ?? 0} break minutes remaining today.`
          : `[Demo Rule-Based Assistant] You are at ${params.weightedCompletion}% verified completion and need ${gap}% more verified progress to unlock today's full entertainment window. Only tasks with VERIFIED or PARTIALLY_VERIFIED evidence count.`,
    };
  }

  if (lower.includes('revise') || lower.includes('revision') || lower.includes('exam')) {
    return {
      mode: 'DEMO',
      reply: `[Demo Rule-Based Assistant] Effective exam revision uses active recall + spaced blocks: spend 30m solving problems without notes, 10m checking mistakes, and write a concise 1-page summary sheet to submit as task evidence.`,
    };
  }

  return {
    mode: 'DEMO',
    reply: `[Demo Rule-Based Assistant — No Live AI API Key] Hi ${params.studentName}! You have ${params.pendingTasks.length} pending task(s) (${overdue.length} overdue) and are at ${params.weightedCompletion}% of your ${params.dailyTarget}% verified target. Try asking: "plan my day", "break down my next task", "how close am I to unlocking?", or "revision strategy".`,
  };
}
