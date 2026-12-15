import { HttpService } from "@nestjs/axios";
import { Address } from "nodemailer/lib/mailer";
import MailMessage from "nodemailer/lib/mailer/mail-message";
import { of } from "rxjs";
import { MSGraphMailTransport } from "./graph-mail";

type Recipients = string | Address | (string | Address)[];

describe("MSGraphMailTransport", () => {
  let post: jest.Mock;
  let transport: MSGraphMailTransport;

  beforeEach(() => {
    post = jest.fn((url: string) =>
      url.includes("login.microsoftonline.com")
        ? of({ data: { access_token: "token", expires_in: 3600 } })
        : of({ status: 202 }),
    );
    const httpService = {
      axiosRef: { defaults: { headers: {} } },
      post,
    } as unknown as HttpService;
    transport = new MSGraphMailTransport(httpService, {
      clientId: "client",
      clientSecret: "secret",
      tenantId: "tenant",
    });
  });

  const send = (data: { to?: Recipients; cc?: Recipients; bcc?: Recipients }) =>
    new Promise<void>((resolve, reject) =>
      transport.send(
        {
          data: { from: "scicat@psi.ch", subject: "s", text: "t", ...data },
          message: { getEnvelope: () => ({}), messageId: "id" },
        } as unknown as MailMessage,
        (err) => (err ? reject(err) : resolve()),
      ),
    );

  const sentMessage = () => {
    const call = post.mock.calls.find(([url]) => url.endsWith("/sendMail"));
    return call?.[1].message;
  };

  it("keeps a single address as one recipient", async () => {
    await send({ to: "a@psi.ch" });
    expect(sentMessage().toRecipients).toEqual([
      { emailAddress: { address: "a@psi.ch" } },
    ]);
  });

  it("splits a comma-separated list", async () => {
    await send({ to: "a@psi.ch, b@psi.ch,c@psi.ch" });
    expect(sentMessage().toRecipients).toEqual([
      { emailAddress: { address: "a@psi.ch" } },
      { emailAddress: { address: "b@psi.ch" } },
      { emailAddress: { address: "c@psi.ch" } },
    ]);
  });

  it("keeps quoted display names with commas", async () => {
    await send({ to: '"Doe, John" <j@psi.ch>, a@psi.ch' });
    expect(sentMessage().toRecipients).toEqual([
      { emailAddress: { name: "Doe, John", address: "j@psi.ch" } },
      { emailAddress: { address: "a@psi.ch" } },
    ]);
  });

  it("drops empty entries", async () => {
    await send({ to: "a@psi.ch,, " });
    expect(sentMessage().toRecipients).toEqual([
      { emailAddress: { address: "a@psi.ch" } },
    ]);
  });

  it("parses strings in an array and keeps Address objects", async () => {
    await send({
      to: ["a@psi.ch,b@psi.ch", { name: "C", address: "c@psi.ch" }],
    });
    expect(sentMessage().toRecipients).toEqual([
      { emailAddress: { address: "a@psi.ch" } },
      { emailAddress: { address: "b@psi.ch" } },
      { emailAddress: { name: "C", address: "c@psi.ch" } },
    ]);
  });

  it("parses cc and bcc the same way", async () => {
    await send({
      to: "a@psi.ch",
      cc: "b@psi.ch,c@psi.ch",
      bcc: "d@psi.ch,e@psi.ch",
    });
    const message = sentMessage();
    expect(message.ccRecipients).toHaveLength(2);
    expect(message.bccRecipients).toEqual([
      { emailAddress: { address: "d@psi.ch" } },
      { emailAddress: { address: "e@psi.ch" } },
    ]);
  });
});
