import { Resend } from "resend";

const resend = new Resend(process.env.RESEND_API_KEY);

const IMAM_NOTIFICATION_LIST = [
  "muyeen@technopulse.in",
  "gmmkamil@gmail.com",
  "shafeeghani@gmail.com",
];

export async function sendEmailToImam({
  questionOriginal,
  questionEnglish,
  questionKannada,
  language,
  submissionId,
  name,
  email,
  phone,
}) {
  try {
    const result = await resend.emails.send({
      from: "Al Ansar Weekly <editor@alansarweekly.com>",
      to: IMAM_NOTIFICATION_LIST,
      replyTo: "qna@hslaaxa.resend.app",
      subject: `New Question Approved – Al Ansar Weekly [${submissionId}]`,
      html: `
        <div style="font-family:Arial, sans-serif; max-width:600px; margin:auto; padding:20px;">

          <h2 style="color:#1D3F9A; margin-bottom:10px;">
            New Question Approved
          </h2>

          <p style="font-size:16px; color:#333;">
            A new question has been approved and is ready for review.
          </p>

         ${
           language === "kn"
             ? `
  <div style="
    background:#f5f7fb;
    padding:15px;
    border-radius:8px;
    margin:20px 0;
    font-size:16px;
  ">
    <strong>Original Question:</strong><br/>
    ${questionOriginal}
  </div>

  <div style="
    background:#f5f7fb;
    padding:15px;
    border-radius:8px;
    margin:20px 0;
    font-size:16px;
  ">
    <strong>English Translation:</strong><br/>
    ${questionEnglish || "Not available"}
  </div>
`
             : `
  <div style="
    background:#f5f7fb;
    padding:15px;
    border-radius:8px;
    margin:20px 0;
    font-size:16px;
  ">
    <strong>Original Question:</strong><br/>
    ${questionOriginal}
  </div>

  <div style="
    background:#f5f7fb;
    padding:15px;
    border-radius:8px;
    margin:20px 0;
    font-size:16px;
  ">
    <strong>Kannada Translation:</strong><br/>
    ${questionKannada || "Not available"}
  </div>
`
         }

         
<div style="
  background:#f5f7fb;
  padding:15px;
  border-radius:8px;
  margin:20px 0;
  font-size:14px;
">
  <strong>Submitter Information:</strong><br/><br/>
  <strong>Name:</strong> ${name || "Anonymous"}<br/>
  <strong>Email:</strong> ${email || "Not provided"}<br/>
  <strong>Phone:</strong> ${phone || "Not provided"}
</div>

<p style="font-size:14px; color:#555;">
  Submission ID: ${submissionId}
</p>
       
          <p style="margin-top:30px; font-size:12px; color:#777;">
            Al Ansar Weekly
          </p>

        </div>
      `,
    });

    return result;
  } catch (err) {
    console.error("Email to imam failed:", err);
    throw err;
  }
}

export async function sendEmailToUser({ email, question, answer }) {
  return resend.emails.send({
    from: "Al Ansar Weekly <editor@alansarweekly.com>",
    replyTo: "alansarweekly786@gmail.com",
    to: email,
    subject: "Your question has been answered",
    html: `
      <p>Your question:</p>
      <p><strong>${question}</strong></p>

      <p>Answer:</p>
      <p>${answer}</p>

      <p>Thank you for reaching out.</p>
    `,
  });
}

export async function sendQuestionStatusEmail({ email, title, message }) {
  const safeMessage = String(message || "").replace(/[&<>\"]/g, (character) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[character]);
  return resend.emails.send({
    from: "Al Ansar Weekly <editor@alansarweekly.com>",
    replyTo: "alansarweekly786@gmail.com",
    to: email,
    subject: title,
    html: `<p>${safeMessage}</p>`,
  });
}

export async function sendUstaadInviteEmail({ email, displayName, resetLink }) {
  return resend.emails.send({
    from: "Al Ansar Weekly <editor@alansarweekly.com>", to: email,
    subject: "Your Al Ansar Weekly Ustaad account",
    html: `<p>Assalamu Alaikum ${displayName || ""},</p><p>Your Ustaad account is ready. Set your password using this secure link:</p><p><a href="${resetLink}">Set your password</a></p><p>Al Ansar Weekly</p>`,
  });
}

export async function sendRegistrationOtpEmail({ email, code }) {
  return resend.emails.send({
    from: "Al Ansar Weekly <editor@alansarweekly.com>",
    to: email,
    subject: "Your Al Ansar Weekly verification code",
    html: `
      <div style="font-family:Arial,sans-serif;max-width:600px;margin:auto;padding:24px;color:#222;">
        <h2 style="color:#1D3F9A;">Verify your email address</h2>
        <p>Enter this verification code to continue creating your Al Ansar Weekly account:</p>
        <p style="font-size:30px;font-weight:700;letter-spacing:8px;padding:16px 0;">${code}</p>
        <p>This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>
      </div>
    `,
  });
}
