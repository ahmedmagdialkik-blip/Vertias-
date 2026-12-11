import React from 'react';

export interface WelcomeExperienceProps {
  name?: string | null;
  email?: string | null;
  department?: string | null;
  position?: string | null;
  message?: string;
  nextStep?: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  secondaryLabel?: string;
  onSecondary?: () => void;
}

const styles = `
.welcome-scene{min-height:100vh;display:grid;place-items:center;padding:26px 18px;background:radial-gradient(ellipse at 50% 5%,#30402f 0%,#21191d 42%,#171116 100%);color:#1A1217;overflow:hidden}
.welcome-card{position:relative;isolation:isolate;overflow:hidden;width:min(100%,680px);padding:clamp(28px,6vw,58px);text-align:center;background:#EDE6D6;border:1px solid #d4c7aa;box-shadow:0 30px 90px #0008;animation:veritasWelcomeCard .72s cubic-bezier(.18,.8,.24,1) both}
.welcome-card:before{content:"";position:absolute;z-index:-1;inset:0;background:radial-gradient(circle at 50% 0%,#4f9a5720,transparent 44%),linear-gradient(135deg,#ffffff35,transparent 54%)}
.welcome-card:after{content:"";position:absolute;z-index:-1;left:10%;right:10%;top:0;height:2px;background:linear-gradient(90deg,transparent,#4F9A57,#C1A66A,transparent);transform-origin:center;animation:veritasWelcomeLine 1.1s .2s ease-out both}
.welcome-ornament{position:relative;width:104px;height:104px;margin:0 auto 22px;border:1px solid #2F6B3477;border-radius:50%;display:grid;place-items:center;animation:veritasWelcomeSeal .9s .12s cubic-bezier(.18,.8,.24,1) both}
.welcome-ornament:before,.welcome-ornament:after{content:"";position:absolute;inset:8px;border:1px solid #b59c6b88;border-radius:50%}
.welcome-ornament:after{inset:-7px;border-color:#2F6B3444;border-top-color:#2F6B34;animation:veritasWelcomeOrbit 8s linear infinite}
.welcome-monogram{font:600 42px Cinzel,Georgia,serif;color:#2F6B34;letter-spacing:-.08em;text-shadow:0 2px 0 #fff8}
.welcome-eyebrow{margin:0 0 10px;font:600 11px Cinzel,Georgia,serif;letter-spacing:.24em;text-transform:uppercase;color:#436e42;animation:veritasWelcomeText .6s .25s both}
.welcome-title{margin:0;font:600 clamp(28px,5.3vw,45px)/1.14 Cinzel,Georgia,serif;letter-spacing:.035em;color:#1A1217;animation:veritasWelcomeText .7s .35s both}
.welcome-name{display:block;margin-top:12px;font:500 clamp(20px,3vw,26px)/1.25 'Cormorant Garamond',Georgia,serif;color:#2F6B34;animation:veritasWelcomeText .7s .46s both}
.welcome-divider{width:86px;height:1px;margin:24px auto;background:linear-gradient(90deg,transparent,#b39b69,transparent);transform:scaleX(0);animation:veritasWelcomeLine .7s .55s ease-out forwards}
.welcome-message{max-width:48ch;margin:0 auto;color:#40383a;font:400 20px/1.5 'Cormorant Garamond',Georgia,serif;animation:veritasWelcomeText .7s .58s both}
.welcome-meta{display:flex;justify-content:center;gap:8px 18px;flex-wrap:wrap;margin:22px 0 0;color:#645b52;font:600 10px Cinzel,Georgia,serif;letter-spacing:.08em;text-transform:uppercase}
.welcome-meta span{padding:7px 10px;border:1px solid #c7bda8;background:#f7f2e6}
.welcome-next{max-width:54ch;margin:22px auto 0;padding:14px 16px;background:#2F6B3410;border:1px solid #2F6B3433;border-left:3px solid #2F6B34;color:#344c32;text-align:left;font:400 17px/1.45 'Cormorant Garamond',Georgia,serif;animation:veritasWelcomeText .65s .68s both}
.welcome-actions{display:flex;justify-content:center;flex-wrap:wrap;gap:10px;margin-top:26px;animation:veritasWelcomeText .65s .78s both}
.welcome-actions .btn{min-width:190px}
.welcome-spark{position:absolute;width:6px;height:6px;border-radius:50%;background:#C1A66A;opacity:0;animation:veritasWelcomeSpark 1.1s ease-out both}
.welcome-spark.s1{top:17%;left:16%;animation-delay:.25s}.welcome-spark.s2{top:24%;right:15%;animation-delay:.45s}.welcome-spark.s3{bottom:20%;left:12%;animation-delay:.55s}.welcome-spark.s4{bottom:17%;right:13%;animation-delay:.35s}
@keyframes veritasWelcomeCard{from{opacity:0;transform:translateY(24px) scale(.975);filter:blur(6px)}to{opacity:1;transform:translateY(0) scale(1);filter:blur(0)}}
@keyframes veritasWelcomeSeal{from{opacity:0;transform:scale(.55) rotate(-24deg)}to{opacity:1;transform:scale(1) rotate(0)}}
@keyframes veritasWelcomeOrbit{to{transform:rotate(360deg)}}
@keyframes veritasWelcomeLine{from{transform:scaleX(0);opacity:.2}to{transform:scaleX(1);opacity:1}}
@keyframes veritasWelcomeText{from{opacity:0;transform:translateY(12px)}to{opacity:1;transform:translateY(0)}}
@keyframes veritasWelcomeSpark{0%{opacity:0;transform:scale(.2)}35%{opacity:1;transform:scale(1.8)}100%{opacity:0;transform:scale(.3) translateY(-18px)}}
@media(max-width:480px){.welcome-meta{gap:7px}.welcome-meta span{font-size:9px}.welcome-actions{display:grid}.welcome-actions .btn{width:100%}}
@media(prefers-reduced-motion:reduce){.welcome-card,.welcome-ornament,.welcome-eyebrow,.welcome-title,.welcome-name,.welcome-divider,.welcome-message,.welcome-next,.welcome-actions,.welcome-spark{animation:none!important}.welcome-divider{transform:none}.welcome-ornament:after{animation:none}}
`;

export const WelcomeExperience: React.FC<WelcomeExperienceProps> = ({
  name,
  email,
  department,
  position,
  message = 'Your place in the Veritas MUN team is ready to begin.',
  nextStep,
  actionLabel = 'Continue',
  actionHref,
  onAction,
  secondaryLabel,
  onSecondary
}) => (
  <main className="welcome-scene">
    <style>{styles}</style>
    <section className="welcome-card" aria-live="polite">
      <span className="welcome-spark s1" aria-hidden="true"/>
      <span className="welcome-spark s2" aria-hidden="true"/>
      <span className="welcome-spark s3" aria-hidden="true"/>
      <span className="welcome-spark s4" aria-hidden="true"/>
      <div className="welcome-ornament" aria-hidden="true">
        <span className="welcome-monogram">V</span>
      </div>
      <p className="welcome-eyebrow">VERITAS MODEL UNITED NATIONS</p>
      <h1 className="welcome-title">WELCOME TO VERITAS MUN</h1>
      {name ? <span className="welcome-name">{name}</span> : null}
      <div className="welcome-divider"/>
      <p className="welcome-message">{message}</p>
      {(department || position || email) && (
        <div className="welcome-meta">
          {position ? <span>{position}</span> : null}
          {department ? <span>{department}</span> : null}
          {email ? <span>{email}</span> : null}
        </div>
      )}
      {nextStep ? <div className="welcome-next">{nextStep}</div> : null}
      <div className="welcome-actions">
        {actionHref ? (
          <a className="btn" href={actionHref}>{actionLabel}</a>
        ) : (
          <button className="btn" type="button" onClick={onAction}>{actionLabel}</button>
        )}
        {secondaryLabel && onSecondary ? (
          <button className="btn ghost" type="button" onClick={onSecondary}>{secondaryLabel}</button>
        ) : null}
      </div>
    </section>
  </main>
);
