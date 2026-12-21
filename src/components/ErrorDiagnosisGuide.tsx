import React from 'react';
import { DIAGNOSIS_CATALOG } from '../utils/errorDiagnosis';

interface Props {
  lang?: 'zh' | 'en';
}

/** 内置「错误诊断与故障排查指南」：按错误类型回答四个问题。 */
const ErrorDiagnosisGuide: React.FC<Props> = ({ lang = 'zh' }) => {
  const labels = lang === 'zh'
    ? { what: '发生了什么', why: '为什么会发生', action: '应该怎么办', recovery: '什么时候可能恢复', signal: '识别依据' }
    : { what: 'What happened', why: 'Why it happens', action: 'What to do', recovery: 'When it may recover', signal: 'Detected from' };

  return (
    <div className="error-diagnosis-guide">
      {DIAGNOSIS_CATALOG.map((item) => (
        <div className="error-diagnosis-card" key={item.kind}>
          <div className="error-diagnosis-title">{item.title[lang]}</div>
          <div className="error-diagnosis-grid">
            <div><b>{labels.what}</b><span>{item.what[lang]}</span></div>
            <div><b>{labels.why}</b><span>{item.why[lang]}</span></div>
            <div><b>{labels.action}</b><span>{item.action[lang]}</span></div>
            <div><b>{labels.recovery}</b><span>{item.recovery[lang]}</span></div>
          </div>
        </div>
      ))}
      <div className="error-diagnosis-note">
        {lang === 'zh'
          ? '诊断会优先参考服务商返回的 detail，再结合 HTTP 状态码；同一个 403 如果遇到「余额不足」详情，会归为额度问题而不是权限问题。'
          : 'Diagnosis prefers the provider detail, then falls back to the HTTP status. A 403 with an insufficient-quota detail is classified as a quota issue, not a permission issue.'}
      </div>
    </div>
  );
};

export default ErrorDiagnosisGuide;
