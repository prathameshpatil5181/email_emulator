<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${TEMPLATENAME}</title>
  </head>
  <body style="margin: 0; padding: 0; background: #eef2f7;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#eef2f7">
      <tr>
        <td align="center" style="padding: 24px 12px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width: 560px; border-radius: 12px; overflow: hidden;">
            <tr>
              <td bgcolor="${HEADERCOLOR}" style="padding: 24px; text-align: center;">
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
                  ${COMPANYLOGO}
                </table>
                <h1 style="margin: 12px 0 0; font-family: Arial, Helvetica, sans-serif; font-size: 22px; line-height: 1.3; color: #ffffff;">${TEMPLATENAME}</h1>
              </td>
            </tr>
            <tr>
              <td style="padding: 0;">
                <img src="${BACKGROUNDIMAGE}" alt="" width="560" style="display: block; width: 100%; height: auto; border: 0;" />
              </td>
            </tr>
            <tr>
              <td style="padding: 28px; font-family: Arial, Helvetica, sans-serif; font-size: 15px; line-height: 1.6; color: #1f2937;">
                ${MESSAGEBODY}
                <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin: 20px 0; border-top: 1px solid #e2e8f0; border-bottom: 1px solid #e2e8f0;">
                  <tr>
                    <td style="padding: 8px 0; color: #64748b; font-size: 13px;">Reference</td>
                    <td align="right" style="padding: 8px 0; font-weight: bold;">${MERCHANT_REFERENCE}</td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 0; color: #64748b; font-size: 13px;">Amount</td>
                    <td align="right" style="padding: 8px 0; font-weight: bold;">${CURRENCY} ${AMOUNT}</td>
                  </tr>
                  <tr>
                    <td style="padding: 8px 0; color: #64748b; font-size: 13px;">Expires</td>
                    <td align="right" style="padding: 8px 0;">${EXPIRYDATE}</td>
                  </tr>
                </table>
                <p style="margin: 24px 0; text-align: center;">
                  <a href="${PAYMENTLINK}" style="display: inline-block; padding: 12px 24px; border-radius: 8px; background: ${BUTTONCOLOR}; color: #ffffff; font-family: Arial, Helvetica, sans-serif; font-size: 15px; font-weight: bold; text-decoration: none;">${BUTTONTEXT}</a>
                </p>
                <p style="margin: 0; text-align: center; font-size: 12px; line-height: 1.5; color: #94a3b8;">
                  This is a generic sample email for the Email Emulator. Replace it with your own template through <code>TEMPLATE_PATH</code>.
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
</html>
