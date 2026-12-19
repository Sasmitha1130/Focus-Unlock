import { describe, expect, it } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { evaluateTaskEvidence } from '../server/src/services/aiService';

function writeTempFile(name: string, content: string | Buffer): string {
  const p = path.join(os.tmpdir(), `fu-test-${Date.now()}-${name}`);
  fs.writeFileSync(p, content);
  return p;
}

describe('Evidence Extraction & Honest Rule-Based Demo Evaluation', () => {
  it('extracts real PDF text via pdf-parse and evaluates honestly against criteria', async () => {
    const uploads = path.resolve('server/uploads');
    const pdfName = fs.readdirSync(uploads).find((f) => f.endsWith('.pdf'));
    expect(pdfName).toBeTruthy();
    const pdfPath = path.join(uploads, pdfName!);
    const stat = fs.statSync(pdfPath);

    // Unrelated task criteria against the Cardiology AI poster PDF -> REJECTED
    const unrelated = await evaluateTaskEvidence({
      taskTitle: 'Operating Systems CPU Scheduling',
      taskCategory: 'lab_record',
      requiredEvidence: 'Round Robin Gantt chart',
      evaluationCriteria: 'turnaround waiting quantum sjf preemption',
      fileName: pdfName!,
      filePath: pdfPath,
      mimeType: 'application/pdf',
      fileSize: stat.size,
      description: 'Long description trying to game score by writing lots of irrelevant words here.',
    });
    expect(unrelated.mode).toBe('DEMO');
    expect(unrelated.extractionMethod).toBe('pdf-parse');
    expect(unrelated.extractedChars).toBeGreaterThan(500);
    expect(unrelated.status).toBe('REJECTED');

    // Matching task criteria against the Cardiology AI poster PDF -> VERIFIED
    const matching = await evaluateTaskEvidence({
      taskTitle: 'AI in Cardiology Medical Devices Poster',
      taskCategory: 'project',
      requiredEvidence: 'Poster content',
      evaluationCriteria: 'artificial intelligence cardiology medical devices',
      fileName: pdfName!,
      filePath: pdfPath,
      mimeType: 'application/pdf',
      fileSize: stat.size,
      description: '',
    });
    expect(matching.extractionMethod).toBe('pdf-parse');
    expect(matching.status).toBe('VERIFIED');
    expect(matching.score).toBeGreaterThanOrEqual(80);
  });

  it('extracts real DOCX text via mammoth and checks criteria keywords', async () => {
    const uploads = path.resolve('server/uploads');
    const docxName = fs.readdirSync(uploads).find((f) => f.endsWith('.docx'));
    expect(docxName).toBeTruthy();
    const docxPath = path.join(uploads, docxName!);
    const stat = fs.statSync(docxPath);

    const res = await evaluateTaskEvidence({
      taskTitle: 'Cardiology Devices Poster',
      taskCategory: 'project',
      requiredEvidence: 'Draft content',
      evaluationCriteria: 'cardiology learning devices pharmaceutical',
      fileName: docxName!,
      filePath: docxPath,
      mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      fileSize: stat.size,
      description: '',
    });
    expect(res.extractionMethod).toBe('mammoth');
    expect(res.extractedChars).toBeGreaterThan(500);
    expect(res.status).toBe('VERIFIED');
  });

  it('verifies a TXT file containing all configured keywords and flags missing ones', async () => {
    const filePath = writeTempFile(
      'dijkstra.txt',
      'Dijkstra shortest path uses a priority queue to relax edges. Bellman-Ford detects negative cycle graphs and prints the runtime table cleanly.'
    );
    try {
      const full = await evaluateTaskEvidence({
        taskTitle: 'Shortest Path Lab',
        taskCategory: 'programming',
        requiredEvidence: 'Implementation summary',
        evaluationCriteria: 'dijkstra priority queue bellman negative cycle runtime',
        fileName: 'dijkstra.txt',
        filePath,
        mimeType: 'text/plain',
        fileSize: fs.statSync(filePath).size,
        description: '',
      });
      expect(full.status).toBe('VERIFIED');
      expect(full.missingRequirements).toHaveLength(0);

      const partial = await evaluateTaskEvidence({
        taskTitle: 'Shortest Path Lab',
        taskCategory: 'programming',
        requiredEvidence: 'Implementation summary',
        evaluationCriteria: 'dijkstra priority queue floyd warshall astar heuristic',
        fileName: 'dijkstra.txt',
        filePath,
        mimeType: 'text/plain',
        fileSize: fs.statSync(filePath).size,
        description: '',
      });
      expect(partial.status).toBe('PARTIALLY_VERIFIED');
      expect(partial.missingRequirements.length).toBeGreaterThan(0);
    } finally {
      fs.unlinkSync(filePath);
    }
  });

  it('rejects empty 0-byte files and unreadable/blank text files', async () => {
    const emptyPath = writeTempFile('empty.txt', '');
    const tinyPath = writeTempFile('tiny.txt', 'hi');
    try {
      const r1 = await evaluateTaskEvidence({
        taskTitle: 'DBMS Notes',
        taskCategory: 'written_assignment',
        requiredEvidence: 'BCNF notes',
        evaluationCriteria: 'normalization foreign key',
        fileName: 'empty.txt',
        filePath: emptyPath,
        mimeType: 'text/plain',
        fileSize: 0,
        description: 'This very long description must not save an empty file from rejection!',
      });
      expect(r1.status).toBe('REJECTED');
      expect(r1.score).toBe(0);

      const r2 = await evaluateTaskEvidence({
        taskTitle: 'DBMS Notes',
        taskCategory: 'written_assignment',
        requiredEvidence: 'BCNF notes',
        evaluationCriteria: 'normalization foreign key',
        fileName: 'tiny.txt',
        filePath: tinyPath,
        mimeType: 'text/plain',
        fileSize: 2,
        description: '',
      });
      expect(r2.status).toBe('REJECTED');
    } finally {
      fs.unlinkSync(emptyPath);
      fs.unlinkSync(tinyPath);
    }
  });

  it('returns MANUAL_REVIEW_REQUIRED when evaluation criteria are empty or file is an image', async () => {
    const txtPath = writeTempFile(
      'notes.txt',
      'Some substantial study notes about software engineering architecture and clean testing workflows.'
    );
    const pngPath = writeTempFile('handwritten.png', Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0]));
    try {
      const noCriteria = await evaluateTaskEvidence({
        taskTitle: 'Study',
        taskCategory: 'custom',
        requiredEvidence: '',
        evaluationCriteria: '',
        fileName: 'notes.txt',
        filePath: txtPath,
        mimeType: 'text/plain',
        fileSize: fs.statSync(txtPath).size,
        description: '',
      });
      expect(noCriteria.status).toBe('MANUAL_REVIEW_REQUIRED');
      expect(noCriteria.score).toBeLessThan(60);

      const imageRes = await evaluateTaskEvidence({
        taskTitle: 'Handwritten Calculus',
        taskCategory: 'handwritten_notes',
        requiredEvidence: 'Solved pages',
        evaluationCriteria: 'integrals derivatives limits',
        fileName: 'handwritten.png',
        filePath: pngPath,
        mimeType: 'image/png',
        fileSize: fs.statSync(pngPath).size,
        description: '',
      });
      expect(imageRes.status).toBe('MANUAL_REVIEW_REQUIRED');
      expect(imageRes.extractionMethod).toBe('none-ocr-needed');
    } finally {
      fs.unlinkSync(txtPath);
      fs.unlinkSync(pngPath);
    }
  });

  it('does not award PARTIALLY_VERIFIED when zero configured criteria keywords match', async () => {
    const filePath = writeTempFile(
      'title-only.txt',
      'This document repeats operating systems scheduling lab notes without addressing any required rubric criteria terms.'
    );
    try {
      const res = await evaluateTaskEvidence({
        taskTitle: 'Operating Systems Scheduling Lab',
        taskCategory: 'lab_record',
        requiredEvidence: 'Gantt chart',
        evaluationCriteria: 'turnaround waiting quantum preemption',
        fileName: 'title-only.txt',
        filePath,
        mimeType: 'text/plain',
        fileSize: fs.statSync(filePath).size,
        description: '',
      });
      expect(res.status).toBe('MANUAL_REVIEW_REQUIRED');
    } finally {
      fs.unlinkSync(filePath);
    }
  });
});
