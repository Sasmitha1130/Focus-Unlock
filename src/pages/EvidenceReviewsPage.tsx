import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  FileCheck2,
  RefreshCw,
  Send,
  ShieldAlert,
  Upload,
  UserCheck,
} from 'lucide-react';
import { apiFetch } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardHeader } from '../components/ui/Card';
import { ProgressBar } from '../components/ui/ProgressBar';

interface EvidenceRecord {
  id: string;
  fileName: string;
  fileUrl: string;
  fileSize: number;
  mimeType: string;
  description: string;
  submissionNumber: number;
  status: string;
  createdAt: string;
  task: {
    id: string;
    code: string;
    title: string;
    subjectName: string;
    category: string;
    requiredEvidence: string;
    evaluationCriteria: string;
  };
  verificationResult?: {
    mode: 'AI' | 'DEMO' | 'PEER_REVIEW';
    status: string;
    score: number;
    feedback: string;
    extractionMethod?: string | null;
    extractedChars?: number | null;
    missingRequirementsJson: string;
    suggestionsJson: string;
    rejectionReason: string | null;
  } | null;
}

interface ReviewItem {
  id: string;
  status: string;
  note: string;
  createdAt: string;
  requester?: { email: string; profile?: { name: string } | null };
  reviewer?: { email: string; profile?: { name: string } | null };
  evidence: {
    fileName: string;
    fileUrl: string;
    description: string;
    task: { code: string; title: string };
  };
  histories: Array<{ decision: string; feedback: string; createdAt: string }>;
}

interface EligibleReviewer {
  id: string;
  email: string;
  role: string;
  profile: { name: string; rewardPoints: number; reviewReliabilityScore: number } | null;
}

export const EvidenceReviewsPage: React.FC = () => {
  const { refreshUser } = useAuth();
  const [searchParams] = useSearchParams();
  const [tab, setTab] = useState<'submissions' | 'reviews'>('submissions');
  const [tasks, setTasks] = useState<Array<{ id: string; code: string; title: string; requiredEvidence: string; evaluationCriteria: string }>>([]);
  const [evidences, setEvidences] = useState<EvidenceRecord[]>([]);
  const [reviewsData, setReviewsData] = useState<{
    isEligibleReviewer: boolean;
    eligibilityRule: string;
    incoming: ReviewItem[];
    outgoing: ReviewItem[];
    eligibleReviewers: EligibleReviewer[];
  } | null>(null);

  const [selectedTaskId, setSelectedTaskId] = useState(searchParams.get('taskId') || '');
  const [description, setDescription] = useState('');
  const [files, setFiles] = useState<FileList | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [reviewFeedback, setReviewFeedback] = useState<Record<string, string>>({});
  const [selectedReviewerEmail, setSelectedReviewerEmail] = useState('');

  const loadData = useCallback(async () => {
    try {
      const [tRes, eRes, rRes] = await Promise.all([
        apiFetch<{ tasks: Array<{ id: string; code: string; title: string; requiredEvidence: string; evaluationCriteria: string }> }>('/api/tasks'),
        apiFetch<{ evidences: EvidenceRecord[] }>('/api/evidence'),
        apiFetch<{
          isEligibleReviewer: boolean;
          eligibilityRule: string;
          incoming: ReviewItem[];
          outgoing: ReviewItem[];
          eligibleReviewers: EligibleReviewer[];
        }>('/api/reviews'),
      ]);
      setTasks(tRes.tasks);
      setSelectedTaskId((cur) => cur || searchParams.get('taskId') || tRes.tasks[0]?.id || '');
      setEvidences(eRes.evidences);
      setReviewsData(rRes);
      setSelectedReviewerEmail((cur) => cur || rRes.eligibleReviewers[0]?.email || '');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load evidence and reviews.');
    }
  }, [searchParams]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedTaskId || !files || files.length === 0) {
      setError('Select a task and at least one evidence file.');
      return;
    }
    if (files.length > 5) {
      setError('You can upload at most 5 files per submission.');
      return;
    }
    const oversized = Array.from(files).find((f) => f.size > 10 * 1024 * 1024);
    if (oversized) {
      setError(`"${oversized.name}" exceeds the 10MB file size limit.`);
      return;
    }
    setUploading(true);
    setUploadProgress(25);
    setError('');
    setMessage('');
    try {
      const fd = new FormData();
      fd.append('taskId', selectedTaskId);
      fd.append('description', description);
      Array.from(files).forEach((f) => fd.append('files', f));

      setUploadProgress(65);
      await apiFetch('/api/evidence/upload', { method: 'POST', body: fd });
      setUploadProgress(100);
      setDescription('');
      setFiles(null);
      if (fileInputRef.current) fileInputRef.current.value = '';
      setMessage('Evidence uploaded and evaluated! Progress & unlock gate updated.');
      window.dispatchEvent(new CustomEvent('fu:data-updated'));
      await Promise.all([loadData(), refreshUser()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setUploading(false);
      setTimeout(() => setUploadProgress(0), 600);
    }
  };

  const handleReEvaluate = async (id: string) => {
    setError('');
    setMessage('');
    try {
      await apiFetch(`/api/evidence/${id}/evaluate`, { method: 'POST' });
      setMessage('Evidence re-evaluated (duplicate reward points are blocked automatically).');
      window.dispatchEvent(new CustomEvent('fu:data-updated'));
      await Promise.all([loadData(), refreshUser()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Re-evaluation failed.');
    }
  };

  const handleRequestPeerReview = async (id: string) => {
    setError('');
    setMessage('');
    try {
      await apiFetch(`/api/evidence/${id}/request-review`, {
        method: 'POST',
        body: JSON.stringify({
          reviewerEmail: selectedReviewerEmail || undefined,
          note: 'Requesting peer/teacher verification review',
        }),
      });
      setMessage('Manual review request sent.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request review');
    }
  };

  const handleDecideReview = async (
    reviewId: string,
    decision: 'APPROVED' | 'REJECTED' | 'NEEDS_RESUBMISSION'
  ) => {
    const feedback = reviewFeedback[reviewId]?.trim() || `Marked as ${decision}`;
    try {
      await apiFetch(`/api/reviews/${reviewId}/decide`, {
        method: 'POST',
        body: JSON.stringify({ decision, feedback }),
      });
      setMessage(`Review saved: ${decision}.`);
      window.dispatchEvent(new CustomEvent('fu:data-updated'));
      await Promise.all([loadData(), refreshUser()]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit decision.');
    }
  };

  const activeTaskMeta = tasks.find((t) => t.id === selectedTaskId);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1E1633] tracking-tight">
            Evidence &amp; Reviews
          </h1>
          <p className="text-sm text-[#6B6285] mt-0.5">
            Upload PDFs, DOCX, code, text, or images for rule-based demo checking or peer/teacher verification.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white p-1 rounded-xl border border-[#ECEAF6]">
          <button
            type="button"
            onClick={() => setTab('submissions')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'submissions' ? 'bg-[#7139D8] text-white' : 'text-[#5C5377]'
            }`}
          >
            My Evidence ({evidences.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('reviews')}
            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
              tab === 'reviews' ? 'bg-[#7139D8] text-white' : 'text-[#5C5377]'
            }`}
          >
            Peer &amp; Mentor Reviews ({reviewsData?.incoming.length ?? 0})
          </button>
        </div>
      </div>

      {message && (
        <div className="p-3 rounded-xl bg-[#E8F8F1] text-[#1A8F63] text-xs font-semibold">
          {message}
        </div>
      )}
      {error && (
        <div className="p-3 rounded-xl bg-[#FEECEF] text-[#D13A54] text-xs font-semibold">
          {error}
        </div>
      )}

      {tab === 'submissions' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Upload Form */}
          <Card padding="md" className="lg:col-span-5 space-y-4">
            <CardHeader
              title="Submit Task Evidence"
              subtitle="PDF, DOCX, TXT, MD, code files, or images (max 10MB each)"
              action={<Upload className="w-4.5 h-4.5 text-[#7139D8]" />}
            />

            <form onSubmit={handleUpload} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1">Select Task</label>
                <select
                  aria-label="Select task for evidence upload"
                  value={selectedTaskId}
                  onChange={(e) => setSelectedTaskId(e.target.value)}
                  className="w-full h-10 px-3 rounded-xl border border-[#E5E1F2] text-sm bg-white"
                >
                  {tasks.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.code} — {t.title}
                    </option>
                  ))}
                </select>
              </div>

              {activeTaskMeta && (
                <div className="p-3 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] text-[11px] space-y-1">
                  <p>
                    <strong className="text-[#38205F]">Required:</strong>{' '}
                    {activeTaskMeta.requiredEvidence || 'Not configured'}
                  </p>
                  <p>
                    <strong className="text-[#38205F]">Criteria:</strong>{' '}
                    {activeTaskMeta.evaluationCriteria || 'Not configured (will request manual review)'}
                  </p>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Evidence Files (1–5 files)
                </label>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".png,.jpg,.jpeg,.webp,.pdf,.txt,.md,.doc,.docx,.py,.js,.ts,.tsx,.jsx,.json,.csv,.sql,.java,.cpp,.c,.html,.css,.zip"
                  aria-label="Choose evidence files"
                  onChange={(e) => setFiles(e.target.files)}
                  className="w-full text-xs file:mr-3 file:py-2 file:px-3 file:rounded-xl file:border-0 file:bg-[#F1EBFF] file:text-[#7139D8] file:font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1">
                  Student Explanation (Optional)
                </label>
                <textarea
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Briefly explain what you completed. Note: Rule-Based Demo evaluation checks extracted file text, not explanation length."
                  className="w-full p-3 rounded-xl border border-[#E5E1F2] text-sm"
                />
              </div>

              {uploadProgress > 0 && (
                <ProgressBar value={uploadProgress} height="sm" showLabel label="Uploading & extracting" />
              )}

              <Button
                type="submit"
                variant="primary"
                className="w-full"
                disabled={uploading}
                leftIcon={<FileCheck2 className="w-4 h-4" />}
              >
                {uploading ? 'Evaluating Document...' : 'Upload & Evaluate Evidence'}
              </Button>
            </form>
          </Card>

          {/* Submissions History */}
          <div className="lg:col-span-7 space-y-4">
            {evidences.length === 0 ? (
              <Card padding="lg" className="text-center text-xs text-[#7C7396]">
                No evidence submissions yet. Upload a PDF, DOCX, text, or image file to begin.
              </Card>
            ) : (
              evidences.map((ev) => {
                const vr = ev.verificationResult;
                let missing: string[] = [];
                let suggestions: string[] = [];
                if (vr) {
                  try {
                    missing = JSON.parse(vr.missingRequirementsJson) as string[];
                  } catch {
                    missing = [];
                  }
                  try {
                    suggestions = JSON.parse(vr.suggestionsJson) as string[];
                  } catch {
                    suggestions = [];
                  }
                }
                const modeLabel =
                  vr?.mode === 'AI'
                    ? 'Live AI'
                    : vr?.mode === 'PEER_REVIEW'
                      ? 'Peer / Teacher'
                      : 'Rule-Based Demo';

                return (
                  <Card key={ev.id} padding="md" className="space-y-3">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <Badge tone="purple">{ev.task.code}</Badge>
                          <span className="text-xs font-bold text-[#1E1633]">
                            {ev.task.title}
                          </span>
                        </div>
                        <p className="text-xs text-[#7C7396] mt-1">
                          File:{' '}
                          <a
                            href={ev.fileUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="text-[#7139D8] font-semibold hover:underline"
                          >
                            {ev.fileName}
                          </a>{' '}
                          · Attempt #{ev.submissionNumber} · {(ev.fileSize / 1024).toFixed(1)} KB
                        </p>
                      </div>

                      <div className="flex items-center gap-2 flex-wrap">
                        {vr && (
                          <Badge tone={vr.mode === 'AI' ? 'blue' : vr.mode === 'PEER_REVIEW' ? 'green' : 'gold'}>
                            {modeLabel}
                          </Badge>
                        )}
                        <Badge
                          tone={
                            ev.status === 'VERIFIED'
                              ? 'green'
                              : ev.status === 'REJECTED'
                                ? 'red'
                                : 'purple'
                          }
                        >
                          {ev.status.replace(/_/g, ' ')}
                        </Badge>
                      </div>
                    </div>

                    {ev.mimeType.startsWith('image/') && (
                      <img
                        src={ev.fileUrl}
                        alt={ev.fileName}
                        className="max-h-40 rounded-xl border border-[#ECEAF6] object-contain bg-[#FAF9FE]"
                      />
                    )}

                    {vr && (
                      <div className="p-3.5 rounded-xl bg-[#FAF9FE] border border-[#ECEAF6] space-y-2 text-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 font-bold">
                          <span className="text-[#38205F]">
                            Evaluation Score
                            {vr.extractionMethod && (
                              <span className="font-normal text-[#7C7396] ml-1.5">
                                ({vr.extractionMethod} · {vr.extractedChars ?? 0} chars extracted)
                              </span>
                            )}
                          </span>
                          <span className="text-[#7139D8]">{vr.score}/100</span>
                        </div>
                        <p className="text-[#4B4168] leading-relaxed">{vr.feedback}</p>
                        {vr.rejectionReason && (
                          <p className="text-[#D13A54] font-semibold">
                            Rejection Reason: {vr.rejectionReason}
                          </p>
                        )}
                        {missing.length > 0 && (
                          <div className="text-[#38205F]">
                            <strong>Missing: </strong>
                            {missing.join('; ')}
                          </div>
                        )}
                        {suggestions.length > 0 && (
                          <ul className="list-disc pl-4 text-[#6B6285] space-y-0.5">
                            {suggestions.map((s, idx) => (
                              <li key={idx}>{s}</li>
                            ))}
                          </ul>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Button
                        size="sm"
                        variant="outline"
                        leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                        onClick={() => void handleReEvaluate(ev.id)}
                      >
                        Re-evaluate
                      </Button>
                      <Button
                        size="sm"
                        variant="secondary"
                        leftIcon={<Send className="w-3.5 h-3.5" />}
                        onClick={() => void handleRequestPeerReview(ev.id)}
                      >
                        Request Manual Review
                      </Button>
                    </div>
                  </Card>
                );
              })
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <Card padding="md" className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              {reviewsData?.isEligibleReviewer ? (
                <UserCheck className="w-5 h-5 text-[#24B47E]" />
              ) : (
                <ShieldAlert className="w-5 h-5 text-[#F3B64A]" />
              )}
              <div>
                <p className="font-bold text-[#1E1633]">
                  Reviewer Status:{' '}
                  {reviewsData?.isEligibleReviewer ? 'Eligible' : 'Not Eligible Yet'}
                </p>
                <p className="text-[#6B6285]">{reviewsData?.eligibilityRule}</p>
              </div>
            </div>

            {reviewsData && reviewsData.eligibleReviewers.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[#6B6285] font-semibold">Default Reviewer:</span>
                <select
                  value={selectedReviewerEmail}
                  onChange={(e) => setSelectedReviewerEmail(e.target.value)}
                  className="h-9 px-2.5 rounded-xl border border-[#E5E1F2] bg-white text-xs"
                >
                  {reviewsData.eligibleReviewers.map((r) => (
                    <option key={r.id} value={r.email}>
                      {r.profile?.name || r.email} ({r.role})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </Card>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card padding="md" className="space-y-3">
              <CardHeader title="Incoming Review Queue" subtitle="Help peers verify their work" />
              {reviewsData?.incoming.length === 0 ? (
                <p className="text-xs text-[#7C7396]">No incoming review requests.</p>
              ) : (
                reviewsData?.incoming.map((req) => (
                  <div
                    key={req.id}
                    className="p-4 rounded-2xl bg-[#FAF9FE] border border-[#ECEAF6] space-y-2.5 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#1E1633]">
                        {req.evidence.task.code}: {req.evidence.task.title}
                      </span>
                      <Badge tone={req.status === 'APPROVED' ? 'green' : 'purple'}>
                        {req.status}
                      </Badge>
                    </div>
                    <p className="text-[#6B6285]">
                      From: {req.requester?.profile?.name || req.requester?.email} ·{' '}
                      <a
                        href={req.evidence.fileUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="text-[#7139D8] underline"
                      >
                        {req.evidence.fileName}
                      </a>
                    </p>
                    {req.note && <p className="italic text-[#4B4168]">“{req.note}”</p>}

                    {req.status === 'AWAITING_REVIEW' && (
                      <div className="space-y-2 pt-2">
                        <input
                          value={reviewFeedback[req.id] || ''}
                          onChange={(e) =>
                            setReviewFeedback((prev) => ({
                              ...prev,
                              [req.id]: e.target.value,
                            }))
                          }
                          placeholder="Write constructive feedback..."
                          className="w-full h-9 px-3 rounded-xl border border-[#E5E1F2] bg-white text-xs"
                        />
                        <div className="flex flex-wrap gap-2">
                          <Button
                            size="sm"
                            variant="success"
                            leftIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
                            onClick={() => void handleDecideReview(req.id, 'APPROVED')}
                          >
                            Approve
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleDecideReview(req.id, 'NEEDS_RESUBMISSION')}
                          >
                            Needs Resubmission
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => void handleDecideReview(req.id, 'REJECTED')}
                          >
                            Reject
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </Card>

            <Card padding="md" className="space-y-3">
              <CardHeader title="My Outgoing Requests" subtitle="Review history & status" />
              {reviewsData?.outgoing.length === 0 ? (
                <p className="text-xs text-[#7C7396]">No outgoing peer review requests.</p>
              ) : (
                reviewsData?.outgoing.map((req) => (
                  <div
                    key={req.id}
                    className="p-4 rounded-2xl bg-[#FAF9FE] border border-[#ECEAF6] space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-[#1E1633]">
                        {req.evidence.task.code}: {req.evidence.task.title}
                      </span>
                      <Badge tone={req.status === 'APPROVED' ? 'green' : 'gold'}>
                        {req.status}
                      </Badge>
                    </div>
                    <p className="text-[#6B6285]">
                      Reviewer: {req.reviewer?.profile?.name || req.reviewer?.email}
                    </p>
                    {req.histories[0] && (
                      <p className="text-[#38205F] font-medium">
                        Feedback: {req.histories[0].feedback}
                      </p>
                    )}
                  </div>
                ))
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
};
