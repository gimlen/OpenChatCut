// Provider configuration page, field rendering, and connection tests.
import './decision-select.css';
import { DECISIONS, decisionServices, defaultDecisionModel } from '../../../shared/decision';
import { decisionMark } from '../../../shared/decision-catalog';
import { useVisibleRefresh } from '../useLiveDirectories';
import { useEffect, useState } from 'react';
import { theme, themeAlpha } from '../../theme';
import { t, useT } from '../../i18n/locale';
import { VendorIcon } from './vendorIcons';
import { Icon } from '../icons';
import { CodexAccountCard } from './CodexAccountCard';
import type { CodexAgentModel } from '../../../shared/codex-agent';
import { copilotReasoningOptions } from './copilotReasoning';
import { ClaudeCodeVendorPane } from './ClaudeCodeVendorPane';
import { FalModelNote } from './FalModelNote';
import { shouldRenderModelPicker } from './codexReasoning';
import { llmProviderConfigNames, normalizeLlmProvider } from '../../../shared/llm-providers';
import { MODEL_CAPABILITY_OVERRIDES_KEY } from '../../../shared/model-capabilities';
import { filterSelectableModels } from '../../../shared/model-retirements';
import { DirectoryStatus, ModelInput, RetirementHint, TextInput } from './ModelInput';
import { CopilotVendorPane } from './CopilotVendorPane';
import { ModelCapabilityEditor } from './ModelCapabilityEditor';
import { XaiOauthVendorPane } from './XaiOauthVendorPane';
import { VisionModelPane } from './VisionModelPane';
import { LocalAsrPane } from './LocalAsrPane';
import { LocalModelPackPane } from './LocalModelPackPane';
import { SemanticModelPackPane } from './SemanticModelPackPane';
import { SettingsNoteAction } from './SettingsNoteAction.tsx';
import { StorageLocationStatus } from './StorageLocationStatus';
import type { FieldCtx } from './settingsFieldContext';
export type { FieldCtx } from './settingsFieldContext';
import {
  fieldPlaceholder, isModelField, modelValue, selectOptionLabel, selectOptions, vendorConfigured,
  type KeyStatusResponse, type SelectOption, type SettingsField, type SettingsVendorPage,
  type StagedValues as Values,
} from './settingsSchema';
import {
  browseBtn, clearBtn, fieldCardBox, fieldHead, fieldHint, input, ON, pageNote,
  pane, select, sourceTag, testBtn, testMsg, testRow, WARN,
} from './settingsVendorPane.styles';
export { ON, WARN } from './settingsVendorPane.styles';

const CAPABILITY_OVERRIDE_FIELD: SettingsField = {
  name: MODEL_CAPABILITY_OVERRIDES_KEY, label: '模型能力', kind: 'text', defaultLabel: '',
};

function capabilityOverridesValue(ctx: FieldCtx): string {
  return ctx.values[MODEL_CAPABILITY_OVERRIDES_KEY]
    ?? modelValue(ctx.status, MODEL_CAPABILITY_OVERRIDES_KEY);
}

function apiModelId(page: SettingsVendorPage, ctx: FieldCtx): string {
  const names = llmProviderConfigNames(page.vendor);
  const field = page.fields.find((candidate) => candidate.name === names.model);
  return (ctx.values[names.model] ?? modelValue(ctx.status, names.model)) || field?.defaultLabel || '';
}

// ──Provider configuration page ────────────────────────────────────────────────────────

export function VendorPane({ page, hint, ctx }: {
  page: SettingsVendorPage; hint: string; ctx: FieldCtx;
}) {
  const t = useT();
  const cli = page.connection === 'codex' && ctx.codex.status?.account?.type === 'chatgpt' ? ctx.codex
    : page.connection === 'claude-code' && ctx.claudeCode.status?.account?.loggedIn ? ctx.claudeCode
    : page.connection === 'copilot' && ctx.copilot.status?.authenticated && ctx.copilot.status.supported ? ctx.copilot
    : undefined;
  useVisibleRefresh(Boolean(cli), () => {
    if (cli && !cli.modelBusy) void cli.discoverModels();
  });
  if (page.connection === 'codex') return <CodexVendorPane page={page} hint={hint} ctx={ctx} />;
  if (page.connection === 'copilot') return (
    <CopilotVendorPane page={page} hint={hint} ctx={ctx} rawOverrides={capabilityOverridesValue(ctx)}
      onOverridesChange={(value) => ctx.onStage(CAPABILITY_OVERRIDE_FIELD, value)}>
      {page.fields.map((field) => <FieldRow key={field.name} field={field} ctx={ctx} />)}
    </CopilotVendorPane>
  );
  if (page.connection === 'claude-code') return (
    <ClaudeCodeVendorPane page={page} hint={hint} ctx={ctx} rawOverrides={capabilityOverridesValue(ctx)}
      onOverridesChange={(value) => ctx.onStage(CAPABILITY_OVERRIDE_FIELD, value)}>
      {page.fields.map((field) => <FieldRow key={field.name} field={field} ctx={ctx} />)}
    </ClaudeCodeVendorPane>
  );
  if (page.connection === 'xai-oauth') return <XaiOauthVendorPane page={page} hint={hint} ctx={ctx} />;
  if (page.key === 'llm/vision') return <VisionModelPane />;
  if (page.kind === 'local-models') return <LocalModelsPane page={page} fields={page.fields} ctx={ctx} />;
  const on = vendorConfigured(ctx.status, page, ctx.codex.status, ctx.copilot.status, ctx.claudeCode.status);
  return (
    <div style={pane}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <VendorIcon vendor={page.vendor} size={18} />
          <b style={{ fontSize: 13 }}>{t(page.title)}</b>
          <span style={{ fontSize: 11, color: on ? ON : theme.textDim }}>{on ? t('已配置') : t('未配置')}</span>
        </div>
        <div style={{ fontSize: 11.5, color: theme.textDim, marginTop: 3, paddingLeft: 26 }}>{t(hint)}</div>
      </div>
      <section style={fieldCardBox}>
        {page.key === 'storage/projects' && <StorageLocationStatus status={ctx.status} refresh={ctx.refreshStatus} />}
        {page.note && <div style={pageNote}>{t(page.note)}</div>}
        {page.noteAction && <SettingsNoteAction config={page.noteAction} onOpenPage={ctx.openPage} />}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: page.note ? 9 : 0 }}>
          {page.fields.filter(f => !page.key.startsWith('jev/') || f.kind !== 'toggle')
            .map(f => <FieldRow key={f.name} field={f} ctx={ctx} />)}
          {page.key.startsWith('jev/') && (
            <div className="cc-decision-features">
              {page.fields.filter(f => f.kind === 'toggle').map(f => <FieldRow key={f.name} field={f} ctx={ctx} />)}
            </div>
          )}
        </div>
        <FalModelNote page={page} status={ctx.status} values={ctx.values} />
        {page.key.startsWith('llm/') && (
          <ModelCapabilityEditor backend="api" provider={normalizeLlmProvider(page.vendor)}
            modelId={apiModelId(page, ctx)} rawOverrides={capabilityOverridesValue(ctx)}
            onChange={(value) => ctx.onStage(CAPABILITY_OVERRIDE_FIELD, value)} />
        )}
      </section>
      {page.key !== 'storage/projects' && <TestConnectionRow page={page} ctx={ctx} />}
    </div>
  );
}

function CodexVendorPane({ page, hint, ctx }: {
  page: SettingsVendorPage; hint: string; ctx: FieldCtx;
}) {
  const t = useT();
  const status = ctx.codex.status;
  const statusLabel = !status ? t('状态未知')
    : !status.installed ? t('CLI 未安装')
      : status.loginPending || ctx.codex.login ? t('登录中')
        : status.account?.type === 'chatgpt' ? t('已登录')
          : status.account ? t('API Key 模式')
            : status.error || ctx.codex.error ? t('连接异常') : t('未登录');
  const on = vendorConfigured(ctx.status, page, status);
  const selected = selectedCodexModel(ctx);
  const capabilityModelId = (ctx.values.CODEX_MODEL ?? modelValue(ctx.status, 'CODEX_MODEL'))
    || ctx.codex.models.find((model) => model.isDefault)?.id
    || '';
  return (
    <div style={pane}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <VendorIcon vendor={page.vendor} size={18} />
          <b style={{ fontSize: 13 }}>{t(page.title)}</b>
          <span style={{ fontSize: 11, color: on ? ON : theme.textDim }}>{statusLabel}</span>
        </div>
        <div style={{ fontSize: 11.5, color: theme.textDim, marginTop: 3, paddingLeft: 26 }}>{t(hint)}</div>
      </div>
      <CodexAccountCard controller={ctx.codex} />
      <section style={fieldCardBox}>
        {page.note && <div style={pageNote}>{t(page.note)}</div>}
        {page.noteAction && <SettingsNoteAction config={page.noteAction} onOpenPage={ctx.openPage} />}
        {page.key === 'voice/qwen3-local' && (
          <>
            <Qwen3RuntimePane ctx={ctx} />
            <Qwen3ModelsPane ctx={ctx} />
            <Qwen3ReferencePane ctx={ctx} />
          </>
        )}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginTop: page.note ? 9 : 0 }}>
          {page.fields.map((field) => <FieldRow key={field.name} field={field} ctx={ctx} />)}
        </div>
        {capabilityModelId && (
          <ModelCapabilityEditor backend="codex" provider="openai" codexImageInput={selected?.supportsImages}
            modelId={capabilityModelId}
            rawOverrides={capabilityOverridesValue(ctx)}
            onChange={(value) => ctx.onStage(CAPABILITY_OVERRIDE_FIELD, value)} />
        )}
      </section>
    </div>
  );
}

function LocalModelsPane({ page, fields, ctx }: {
  page: SettingsVendorPage; fields: readonly SettingsField[]; ctx: FieldCtx;
}) {
  const t = useT();
  const title = page.key === 'local/asr' ? '本地转写' : page.key === 'local/music/packs' ? '节拍与音乐分析' : '画面语义搜索';
  return (
    <div style={pane}>
      <div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {page.icon ? <Icon name={page.icon} size={18} /> : <VendorIcon vendor={page.vendor} size={18} />}
          <b style={{ fontSize: 13 }}>{t(title)}</b>
        </div>
        <div style={{ fontSize: 11.5, color: theme.textDim, marginTop: 3, paddingLeft: 26 }}>
          {t('本地模型按需安装，索引、转写和分析都在本机完成。')}
        </div>
      </div>
      {page.key === 'local/asr' && <LocalAsrPane fields={fields} ctx={ctx} />}
      {page.key === 'local/music/packs' && <LocalModelPackPane
        packIds={['rhythm-lite', 'music-semantics-lite']}
        title="节拍与音乐分析模型"
        description="模型不会自动安装。安装后，节拍与音乐语义分析只在本机运行。" />}
      {page.key === 'local/semantic/setup' && <SemanticModelPackPane />}
    </div>
  );
}

// ── Test connection ───────────────────────────────────────────────────────

interface ProbeRequestResult { body: ProbeResponse; staged: boolean; }
interface ProbeResponse { ok: boolean; message: string; latencyMs?: number; models?: string[]; }
interface ProbeShown { page: string; scope?: object; ok: boolean; message: string; }

/** Unsaved temporary values in the fields on this page → detect overrides; the empty string represents the default value for this test. */
function stagedOverrides(page: SettingsVendorPage, values: Values): Record<string, string> {
  const overrides: Record<string, string> = {};
  for (const f of page.fields) {
    const v = values[f.name];
    if (v !== undefined) overrides[f.name] = v.trim();
  }
  return overrides;
}

async function requestProbe(page: SettingsVendorPage, ctx: FieldCtx, translate: typeof t): Promise<ProbeRequestResult> {
  const overrides = stagedOverrides(page, ctx.values);
  if (page.kind === 'settings' && page.fields[0]) {
    const field = page.fields[0];
    const effectiveValue = ctx.values[field.name] ?? modelValue(ctx.status, field.name);
    if (effectiveValue?.trim()) overrides[field.name] = effectiveValue.trim();
    else delete overrides[field.name];
  }
  const staged = Object.keys(ctx.values).some((name) => page.fields.some((field) => field.name === name));
  const res = await fetch('/api/keys/test', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ page: page.key, overrides }),
  });
  const body = await res.json().catch(() => null) as ProbeResponse | null;
  if (!body || typeof body.message !== 'string') throw new Error(translate('测试请求失败 ({n})', { n: res.status }));
  return { body, staged };
}

export function TestConnectionRow({ page, ctx }: { page: SettingsVendorPage; ctx: FieldCtx }) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ProbeShown | null>(null);
  const scope = ctx.directory?.scope;
  const shown = result && result.page === page.key && result.scope === scope ? result : null;

  const test = async (): Promise<void> => {
    setBusy(true); setResult(null);
    try {
      const { body, staged } = await requestProbe(page, ctx, t);
      const suffix = staged && body.ok ? t('（按当前输入测试，记得保存）') : '';
      // The server appends measured latency after the translatable status.
      const latency = body.message.match(/ · \d+ms$/)?.[0] ?? '';
      const message = t(body.message.slice(0, body.message.length - latency.length)) + latency;
      setResult({ page: page.key, scope, ok: body.ok, message: message + suffix });
      const modelField = page.fields.find((field) => field.discoverableModel);
      if (body.ok && modelField && Array.isArray(body.models)) {
        ctx.onModelsDiscovered(modelField.name, body.models);
      }
    } catch (err) {
      setResult({ page: page.key, scope, ok: false, message: err instanceof Error ? err.message : String(err) });
    } finally {
      setBusy(false);
    }
  };

  const discoversModels = page.fields.some((field) => field.discoverableModel);
  const isProxy = page.key === 'agent/proxy';
  const localCheck = page.key.startsWith('jev/');
  return (
    <div style={testRow}>
      <button type="button" onClick={() => { void test(); }} disabled={busy}
        style={{ ...testBtn, opacity: busy ? 0.6 : 1, cursor: busy ? 'default' : 'pointer' }}>
        {busy ? t('测试中…') : localCheck ? t('检查配置') : discoversModels ? t('测试并读取模型') : isProxy ? t('测试代理连接') : t('测试连接')}
      </button>
      {shown && (
        <span style={{ ...testMsg, color: shown.ok ? ON : WARN }} title={shown.message}>
          {shown.ok ? '✓ ' : '✗ '}{shown.message}
        </span>
      )}
      {!shown && !busy && (
        <span style={{ ...testMsg, color: theme.textDim }}>
          {localCheck ? t('仅检查本地配置，不调用付费接口。') : discoversModels
            ? t('验证地址与密钥，并读取该接口可用的模型')
            : isProxy ? t('使用当前代理地址访问外网探测端点') : t('发一条最小请求验证 Key 与地址可用')}
        </span>
      )}
    </div>
  );
}

// ──Field rendering ────────────────────────────────────────────────────────

function selectedCodexModel(ctx: FieldCtx): CodexAgentModel | undefined {
  const selectedId = ctx.values.CODEX_MODEL ?? modelValue(ctx.status, 'CODEX_MODEL');
  return ctx.codex.models.find((model) => model.id === selectedId)
    ?? (selectedId ? undefined : ctx.codex.models.find((model) => model.isDefault));
}

function codexReasoningOptions(
  ctx: FieldCtx,
  formatDefault: (effort?: string) => string,
): readonly SelectOption[] {
  const model = selectedCodexModel(ctx);
  return [
    { value: '', label: formatDefault(model?.defaultReasoningEffort ?? undefined) },
    ...(model?.supportedReasoningEfforts.map((option) => ({
      value: option.reasoningEffort,
      label: option.reasoningEffort,
    })) ?? []),
  ];
}


interface Qwen3ReferenceStatus {
  audio: { configured: boolean; bytes: number };
  transcript: { configured: boolean; bytes: number };
}

function Qwen3ReferencePane({ ctx }: { ctx: FieldCtx }) {
  const t = useT();
  const [status, setStatus] = useState<Qwen3ReferenceStatus | null>(null);
  const [busy, setBusy] = useState<'audio' | 'transcript' | null>(null);
  const [error, setError] = useState<string | null>(null);

  const refresh = async (): Promise<void> => {
    const response = await fetch('/api/qwen3-voice-reference');
    const value = await response.json().catch(() => null) as Qwen3ReferenceStatus | { error?: string } | null;
    if (!response.ok || !value || !('audio' in value) || !('transcript' in value)) {
      throw new Error(value && 'error' in value && value.error ? value.error : t('Не удалось прочитать состояние голосового референса'));
    }
    setStatus(value);
  };

  useEffect(() => {
    let active = true;
    void fetch('/api/qwen3-voice-reference')
      .then(async (response) => {
        const value = await response.json().catch(() => null) as Qwen3ReferenceStatus | null;
        if (!response.ok || !value || !('audio' in value) || !('transcript' in value)) {
          throw new Error(t('Не удалось прочитать состояние голосового референса'));
        }
        if (active) setStatus(value);
      })
      .catch((reason: unknown) => {
        if (active) setError(reason instanceof Error ? reason.message : String(reason));
      });
    return () => { active = false; };
  }, [t]);

  const upload = async (kind: 'audio' | 'transcript', file: File): Promise<void> => {
    setBusy(kind);
    setError(null);
    try {
      const expectedExtension = kind === 'audio' ? /\.wav$/i : /\.txt$/i;
      const limit = kind === 'audio' ? 50 * 1024 * 1024 : 50_000;
      if (!expectedExtension.test(file.name)) {
        throw new Error(kind === 'audio' ? t('Выберите файл WAV') : t('Выберите файл TXT'));
      }
      if (!file.size || file.size > limit) {
        throw new Error(kind === 'audio' ? t('WAV должен быть непустым и не больше 50 МиБ') : t('TXT должен быть непустым и не больше 50 КБ'));
      }
      const response = await fetch('/api/qwen3-voice-reference/' + kind, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: file,
      });
      const value = await response.json().catch(() => null);
      if (!response.ok) throw new Error(value && typeof value.error === 'string' ? value.error : t('Не удалось импортировать файл'));
      await refresh();
      await ctx.refreshStatus();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(null);
    }
  };

  const clear = async (kind: 'audio' | 'transcript'): Promise<void> => {
    setBusy(kind);
    setError(null);
    try {
      const response = await fetch('/api/qwen3-voice-reference/' + kind, { method: 'DELETE' });
      const value = await response.json().catch(() => null);
      if (!response.ok) throw new Error(value && typeof value.error === 'string' ? value.error : t('Не удалось удалить файл'));
      await refresh();
      await ctx.refreshStatus();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7, padding: '9px 0', borderTop: '1px solid ' + theme.border, borderBottom: '1px solid ' + theme.border }}>
      <b style={{ fontSize: 11.5 }}>{t('Локальный голосовой референс')}</b>
      <span style={fieldHint}>{t('WAV и TXT хранятся внутри данных OpenChatCut. Они не читаются из других проектов и не отправляются в R2.')}</span>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <label style={browseBtn}>
          {busy === 'audio' ? t('Импорт WAV…') : t('Выбрать WAV')}
          <input type="file" accept=".wav,audio/wav" disabled={busy !== null}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void upload('audio', file);
            }} style={{ display: 'none' }} />
        </label>
        <span style={{ ...fieldHint, color: status?.audio.configured ? ON : theme.textDim }}>
          {status?.audio.configured ? t('WAV сохранён ({size} МиБ)', { size: (status.audio.bytes / 1024 / 1024).toFixed(2) }) : t('WAV не импортирован')}
        </span>
        {status?.audio.configured && <button type="button" onClick={() => { void clear('audio'); }}
          disabled={busy !== null} style={clearBtn}>{t('Удалить')}</button>}
      </div>
      <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
        <label style={browseBtn}>
          {busy === 'transcript' ? t('Импорт TXT…') : t('Выбрать TXT (необязательно)')}
          <input type="file" accept=".txt,text/plain" disabled={busy !== null}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file) void upload('transcript', file);
            }} style={{ display: 'none' }} />
        </label>
        <span style={{ ...fieldHint, color: status?.transcript.configured ? ON : theme.textDim }}>
          {status?.transcript.configured ? t('Текст сохранён ({bytes} байт)', { bytes: status.transcript.bytes }) : t('Текст не добавлен')}
        </span>
        {status?.transcript.configured && <button type="button" onClick={() => { void clear('transcript'); }}
          disabled={busy !== null} style={clearBtn}>{t('Удалить')}</button>}
      </div>
      {error && <span style={{ ...fieldHint, color: WARN }}>{error}</span>}
    </div>
  );
}


interface Qwen3ModelInfo {
  configured: boolean;
  valid: boolean;
  bytes: number;
  filename: string;
  sha256?: string;
  error?: string;
}
interface Qwen3ModelsStatus { talker: Qwen3ModelInfo; codec: Qwen3ModelInfo; }

function Qwen3ModelsPane({ ctx }: { ctx: FieldCtx }) {
  const t = useT();
  const [status, setStatus] = useState<Qwen3ModelsStatus | null>(null);
  const [busy, setBusy] = useState<'talker' | 'codec' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = async (): Promise<void> => {
    const response = await fetch('/api/qwen3-models');
    const value = await response.json().catch(() => null) as Qwen3ModelsStatus | { error?: string } | null;
    if (!response.ok || !value || !('talker' in value) || !('codec' in value)) {
      throw new Error(value && 'error' in value && value.error ? value.error : t('Не удалось получить состояние моделей'));
    }
    setStatus(value);
  };
  useEffect(() => {
    let active = true;
    void fetch('/api/qwen3-models').then(async (response) => {
      const value = await response.json().catch(() => null) as Qwen3ModelsStatus | null;
      if (!response.ok || !value || !('talker' in value) || !('codec' in value)) throw new Error(t('Не удалось получить состояние моделей'));
      if (active) setStatus(value);
    }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : String(reason)); });
    return () => { active = false; };
  }, [t]);
  const upload = async (kind: 'talker' | 'codec', file: File): Promise<void> => {
    setBusy(kind);
    setError(null);
    try {
      const expectedName = kind === 'talker' ? 'qwen-talker-1.7b-base-Q4_K_M.gguf' : 'qwen-tokenizer-12hz-Q4_K_M.gguf';
      if (file.name.toLowerCase() !== expectedName.toLowerCase()) throw new Error(t('Выберите файл {name}', { name: expectedName }));
      const limit = kind === 'talker' ? 3_000_000_000 : 1_000_000_000;
      if (!file.size || file.size > limit) throw new Error(t('Размер файла превышает допустимый предел'));
      const response = await fetch('/api/qwen3-models/' + kind, {
        method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: file,
      });
      const value = await response.json().catch(() => null);
      if (!response.ok) throw new Error(value && typeof value.error === 'string' ? value.error : t('Не удалось импортировать модель'));
      await refresh();
      await ctx.refreshStatus();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(null); }
  };
  const clear = async (kind: 'talker' | 'codec'): Promise<void> => {
    setBusy(kind);
    setError(null);
    try {
      const response = await fetch('/api/qwen3-models/' + kind, { method: 'DELETE' });
      const value = await response.json().catch(() => null);
      if (!response.ok) throw new Error(value && typeof value.error === 'string' ? value.error : t('Не удалось удалить модель'));
      await refresh();
      await ctx.refreshStatus();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(null); }
  };
  const row = (kind: 'talker' | 'codec', model: Qwen3ModelInfo | undefined) => (
    <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
      <label style={browseBtn}>
        {busy === kind ? t('Импорт…') : kind === 'talker' ? t('Выбрать Talker GGUF') : t('Выбрать Tokenizer GGUF')}
        <input type="file" accept=".gguf,application/octet-stream" disabled={busy !== null}
          onChange={(event) => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void upload(kind, file);
          }} style={{ display: 'none' }} />
      </label>
      <span style={{ ...fieldHint, color: model?.valid ? ON : theme.textDim }}>
        {model?.valid
          ? t('Готово · {size} МиБ', { size: (model.bytes / 1024 / 1024).toFixed(1) })
          : model?.configured ? model.error ?? t('Проверка модели не пройдена') : t('Не импортирован')}
      </span>
      {model?.configured && <button type="button" onClick={() => { void clear(kind); }} disabled={busy !== null} style={clearBtn}>{t('Удалить')}</button>}
    </div>
  );
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '9px 0', borderTop: '1px solid ' + theme.border, borderBottom: '1px solid ' + theme.border }}>
      <b style={{ fontSize: 11.5 }}>{t('Модели Qwen3-TTS')}</b>
      <span style={fieldHint}>{t('Обе модели копируются в каталог данных OpenChatCut. Они не зависят от других проектов и не входят в установщик. Лицензия весов Qwen3-TTS — Apache 2.0.')}</span>
      {row('talker', status?.talker)}
      {row('codec', status?.codec)}
      {error && <span style={{ ...fieldHint, color: WARN }}>{error}</span>}
    </div>
  );
}

interface Qwen3RuntimeStatus {
  endpoint: string;
  serverState: 'stopped' | 'starting' | 'managed' | 'external' | 'error';
  serverError?: string;
  runtime: { installed: boolean; available: boolean; backend?: string; source?: string; platform: string };
  models: { talker: Qwen3ModelInfo; codec: Qwen3ModelInfo };
  install: { status: 'idle' | 'running' | 'done' | 'error'; output: string[]; error?: string };
}
function Qwen3RuntimePane({ ctx }: { ctx: FieldCtx }) {
  const t = useT();
  const [status, setStatus] = useState<Qwen3RuntimeStatus | null>(null);
  const [busy, setBusy] = useState<'install' | 'start' | 'stop' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const refresh = async (): Promise<void> => {
    const response = await fetch('/api/qwen3-runtime');
    const value = await response.json().catch(() => null) as Qwen3RuntimeStatus | { error?: string } | null;
    if (!response.ok || !value || !('runtime' in value)) {
      throw new Error(value && 'error' in value && value.error ? value.error : t('Не удалось получить состояние локального движка'));
    }
    setStatus(value);
  };
  useEffect(() => {
    let active = true;
    void fetch('/api/qwen3-runtime').then(async (response) => {
      const value = await response.json().catch(() => null) as Qwen3RuntimeStatus | null;
      if (!response.ok || !value || !('runtime' in value)) throw new Error(t('Не удалось получить состояние локального движка'));
      if (active) setStatus(value);
    }).catch((reason: unknown) => { if (active) setError(reason instanceof Error ? reason.message : String(reason)); });
    return () => { active = false; };
  }, [t]);
  useEffect(() => {
    if (status?.install.status !== 'running') return;
    const timer = setInterval(() => { void refresh().catch((reason) => setError(String(reason))); }, 1200);
    return () => clearInterval(timer);
  }, [status?.install.status]);
  const action = async (name: 'install' | 'start' | 'stop'): Promise<void> => {
    setBusy(name);
    setError(null);
    try {
      const response = await fetch('/api/qwen3-runtime/' + name, { method: 'POST' });
      const value = await response.json().catch(() => null);
      if (!response.ok) throw new Error(value && typeof value.error === 'string' ? value.error : t('Операция локального движка не выполнена'));
      await refresh();
      await ctx.refreshStatus();
    } catch (reason) { setError(reason instanceof Error ? reason.message : String(reason)); }
    finally { setBusy(null); }
  };
  const modelsReady = Boolean(status?.models.talker.valid && status?.models.codec.valid);
  const serverLabel = status?.serverState === 'managed' ? t('Запущен OpenChatCut')
    : status?.serverState === 'external' ? t('Внешний локальный сервер уже работает')
    : status?.serverState === 'starting' ? t('Запускается…')
    : status?.serverState === 'error' ? t('Ошибка запуска') : t('Остановлен');
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 7, padding: '9px 0', borderTop: '1px solid ' + theme.border, borderBottom: '1px solid ' + theme.border }}>
      <b style={{ fontSize: 11.5 }}>{t('Локальный движок Qwen3-TTS')}</b>
      <span style={{ ...fieldHint, color: status?.runtime.installed ? ON : theme.textDim }}>
        {status?.runtime.installed
          ? t('Движок установлен · {backend} · {platform}', { backend: status.runtime.backend ?? 'auto', platform: status.runtime.platform })
          : status?.runtime.available ? t('Найден внешний runtime; его можно скопировать в OpenChatCut') : t('Движок ещё не собран для {platform}', { platform: status?.runtime.platform ?? '' })}
      </span>
      <span style={{ ...fieldHint, color: status?.serverState === 'managed' || status?.serverState === 'external' ? ON : theme.textDim }}>
        {t('Состояние сервера: {state}', { state: serverLabel })}
      </span>
      <span style={fieldHint}>{t('Для Vulkan выберите backend Vulkan и установите Vulkan SDK. Сборка без SDK использует CPU.')}</span>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
        {!status?.runtime.installed && <button type="button" style={browseBtn}
          disabled={busy !== null || status?.install.status === 'running'}
          onClick={() => { void action('install'); }}>
          {busy === 'install' || status?.install.status === 'running' ? t('Сборка…') : status?.runtime.available ? t('Скопировать runtime в OpenChatCut') : t('Собрать локальный движок')}
        </button>}
        {status?.runtime.available && status?.serverState !== 'managed' && status?.serverState !== 'external'
          ? <button type="button" style={browseBtn} disabled={busy !== null || !modelsReady}
              onClick={() => { void action('start'); }}>{busy === 'start' ? t('Запуск…') : t('Запустить')}</button>
          : null}
        {status?.serverState === 'managed' && <button type="button" style={clearBtn}
          disabled={busy !== null} onClick={() => { void action('stop'); }}>
          {busy === 'stop' ? t('Остановка…') : t('Остановить')}
        </button>}
      </div>
      {status?.install.output?.length ? <span style={fieldHint}>{status.install.output.slice(-3).join(' · ')}</span> : null}
      {(error || status?.serverError || status?.install.error) && <span style={{ ...fieldHint, color: WARN }}>{error || status?.serverError || status?.install.error}</span>}
    </div>
  );
}

export function FieldRow({ field, ctx }: { field: SettingsField; ctx: FieldCtx }) {
  const t = useT();
  const { status, reveal, onStage, onToggleClear } = ctx;
  // value: undefined = no temporary changes; '' = temporary cache clear / return to default; the rest = temporary new values.
  const value = ctx.values[field.name];
  const st = status?.keys[field.name];
  const configured = Boolean(st?.configured);
  const stagedClear = value === '' && field.kind !== 'toggle';
  // Model / routing field echoes the current value of the server; secret / base url will never be backfilled.
  const shown = value ?? (isModelField(field) ? modelValue(status, field.name) : '');
  // Select uses the "default" option to clear; toggle's off/on itself is set/clear.
  const clearable = configured && field.kind !== 'select' && field.kind !== 'toggle';
  const directory = ctx.directory?.field === field.name ? ctx.directory : undefined;
  const discovered = field.name === 'CODEX_MODEL'
    ? ctx.codex.models.map((model) => model.id)
    : field.name === 'COPILOT_MODEL'
      ? ctx.copilot.models.filter((model) => model.supportsTools).map((model) => model.id)
      : field.name === 'CLAUDE_CODE_MODEL'
        ? ctx.claudeCode.models.map((model) => model.id)
        : field.discoverableModel ? directory?.models ?? ctx.modelOptions[field.name] ?? [] : [];
  // Pickers offer only models that still work; a saved value survives filtering
  // and is warned about below instead of being silently dropped.
  const models = filterSelectableModels(discovered, { keep: shown });
  const options = field.name === 'CODEX_REASONING_EFFORT'
    ? codexReasoningOptions(ctx, (effort) => effort
      ? t('模型默认（{name}）', { name: effort })
      : t('模型默认'))
    : field.name === 'COPILOT_REASONING_EFFORT'
      ? copilotReasoningOptions(ctx, t('模型默认'))
      : undefined;
  return (
    <label style={{ display: 'flex', flexDirection: 'column', gap: 3 }}>
      <span style={fieldHead}>
        <span style={{ display: 'flex', gap: 6, alignItems: 'center', minWidth: 0 }}>
          {t(field.label)}
          {configured && <span style={sourceTag}>{st?.source === 'env' ? '.env.local' : t('本次设置')}</span>}
        </span>
        {clearable && (
          <button type="button" onClick={(e) => { e.preventDefault(); onToggleClear(field); }}
            style={{ ...clearBtn, color: stagedClear ? WARN : theme.textDim }}>
            {stagedClear ? t('取消清除') : t('清除')}
          </button>
        )}
      </span>
      {field.kind === 'toggle'
        ? <ToggleSwitch field={field} shown={shown} onStage={onStage} />
        : shouldRenderModelPicker(field, models.length)
          ? <ModelInput field={field} shown={shown} models={models} reveal={reveal}
              loading={directory?.pending || (field.name === 'CODEX_MODEL' && ctx.codex.modelBusy)
                || (field.name === 'COPILOT_MODEL' && ctx.copilot.modelBusy)
                || (field.name === 'CLAUDE_CODE_MODEL' && ctx.claudeCode.modelBusy)}
              configured={configured} stagedClear={stagedClear} onStage={onStage} />
          : field.kind === 'select'
          ? <SelectInput field={field} status={status} shown={shown} options={options} onStage={onStage} />
          : field.kind === 'directory'
            ? <DirectoryInput field={field} shown={shown} stagedClear={stagedClear} onStage={onStage} />
            : <TextInput field={field} shown={shown} reveal={reveal} configured={configured}
                stagedClear={stagedClear} onStage={onStage} />}
      {directory && <DirectoryStatus directory={directory} />}
      {field.note && <span style={{ fontSize: 10.5, color: theme.textDim }}>{t(field.note)}</span>}
      {isModelField(field) && <RetirementHint model={shown} />}
    </label>
  );
}

/** Switch field:''/Anything other than '0' = enabled (default), '0' = disabled. On = temporary storage ''(clear key to return to default),
 * Off = Temporary storage '0' - The semantics are naturally consistent with the "'' explicit clear" of buildPatch, and it will take effect immediately after saving. */
function ToggleSwitch({ field, shown, onStage }: {
  field: SettingsField; shown: string;
  onStage: (field: SettingsField, raw: string) => void;
}) {
  const t = useT();
  const optIn = field.defaultValue === '0';
  const on = optIn ? shown === '1' : shown !== '0';
  const next = optIn ? (on ? '' : '1') : (on ? '0' : '');
  return (
    <button
      type="button" role="switch" aria-checked={on} aria-label={t(field.label)}
      onClick={(e) => { e.preventDefault(); onStage(field, next); }}
      style={{
        display: 'inline-flex', alignItems: 'center', gap: 8, alignSelf: 'flex-start',
        font: 'inherit', fontSize: 11.5, color: on ? ON : theme.textDim,
        background: 'none', border: 'none', padding: '2px 0', cursor: 'pointer',
      }}
    >
      <span aria-hidden style={{
        width: 30, height: 17, borderRadius: 999, position: 'relative', flexShrink: 0,
        background: on ? ON : theme.border, transition: 'background .18s ease',
      }}>
        <span style={{
          position: 'absolute', top: 2, left: on ? 15 : 2, width: 13, height: 13,
          borderRadius: '50%', background: theme.textStrong, transition: 'left .18s ease',
          boxShadow: `0 1px 3px ${themeAlpha.shadow(0.4)}`,
        }} />
      </span>
      {on ? t('已启用') : t('已停用')}
    </button>
  );
}

function DirectoryInput({ field, shown, stagedClear, onStage }: {
  field: SettingsField; shown: string; stagedClear: boolean;
  onStage: (field: SettingsField, raw: string) => void;
}) {
  const t = useT();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const picker = window.openChatCutDesktop?.selectDirectory;
  const pick = async (): Promise<void> => {
    if (!picker) return;
    setBusy(true); setError(null);
    try {
      const selected = await picker(shown || undefined);
      if (selected) onStage(field, selected);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('无法打开目录选择器'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <div style={{ display: 'flex', alignItems: 'stretch', gap: 7 }}>
        <input type="text" autoComplete="off" spellCheck={false} value={shown}
          onChange={(e) => onStage(field, e.target.value)}
          placeholder={fieldPlaceholder(field, false, stagedClear)}
          style={{ ...(stagedClear ? { ...input, border: `0.5px solid ${WARN}` } : input), minWidth: 0 }} />
        <button type="button" onClick={(e) => { e.preventDefault(); void pick(); }}
          disabled={!picker || busy} title={!picker ? t('目录选择器仅桌面端可用') : t('选择素材保存目录')}
          style={{ ...browseBtn, opacity: !picker || busy ? 0.55 : 1 }}>
          {busy ? t('选择中…') : t('选择目录')}
        </button>
      </div>
      {!picker && <span style={fieldHint}>{t('目录选择器仅桌面端可用，浏览器中请手动输入绝对路径。')}</span>}
      {error && <span style={{ ...fieldHint, color: WARN }}>{error}</span>}
    </>
  );
}

function SelectInput({ field, status, shown, options, onStage }: {
  field: SettingsField; status: KeyStatusResponse | null; shown: string;
  options?: readonly SelectOption[];
  onStage: (field: SettingsField, raw: string) => void;
}) {
  const opts = options ?? selectOptions(field);
  const unknown = shown !== '' && !opts.some((o) => o.value === shown);  // Manually changing the value of.env.local is also displayed faithfully
  const service = decisionServices.find(id => DECISIONS[id].model === field.name);
  const picker = (
    <select value={shown} className={service ? 'cc-decision-select' : undefined} aria-label={t(field.label)} onChange={(e) => onStage(field, e.target.value)} style={select}>
      {unknown && <option value={shown}>{shown}</option>}
      {opts.map((o) => (
        <option key={o.value} value={o.value} style={service ? {
          backgroundImage: 'url(' + decisionMark(service, o.value || defaultDecisionModel(service)) + ')',
        } : undefined}>{selectOptionLabel(status, field, o)}</option>
      ))}
    </select>
  );
  if (!service) return picker;
  const model = shown || defaultDecisionModel(service);
  return <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
    <img alt="" width={20} height={20} src={decisionMark(service, model)} style={{ objectFit: 'contain', borderRadius: 4, background: `light-dark(${theme.panel}, ${theme.textStrong})` }} />
    {picker}
  </div>;
}
