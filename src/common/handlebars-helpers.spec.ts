import { Logger } from "@nestjs/common";
import * as hb from "handlebars";
import {
  compileJobTemplate,
  registerHelpers,
} from "src/config/job-config/handlebar-utils";
import { JobTemplateContext } from "src/config/job-config/jobconfig.interface";

describe("handlebars helpers", () => {
  beforeAll(() => {
    registerHelpers();
  });

  describe("replace", () => {
    const render = (template: string, context: object = {}) =>
      hb.compile(template)(context);

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it("should censor an email in a job template", () => {
      const template = compileJobTemplate(
        'Censored Email: {{ replace job.contactEmail "^.*@" "***@" }}',
      );
      const context = {
        job: { contactEmail: "user@example.com" },
      } as JobTemplateContext;

      expect(template(context)).toBe("Censored Email: ***@example.com");
    });

    it("should replace all matches case-sensitively by default", () => {
      expect(render('{{replace text "a" "x"}}', { text: "a A a" })).toBe(
        "x A x",
      );
    });

    it.each([
      ["gi", "x x x"],
      ["i", "x A a"],
      ["", "x A a"],
    ])('should support custom flags "%s"', (flags, expected) => {
      expect(
        render('{{replace text "a" "x" flags}}', { text: "a A a", flags }),
      ).toBe(expected);
    });

    it("should use the default flags if the flags variable is undefined", () => {
      expect(
        render('{{replace text "a" "x" missing}}', { text: "a A a" }),
      ).toBe("x A x");
    });

    it("should support escapes and capture groups", () => {
      expect(
        render('{{replace text "(\\w+)-(\\d+)" "$2:$1"}}', {
          text: "ab-12 cd-34",
        }),
      ).toBe("12:ab 34:cd");
    });

    it("should remove matches if the replacement is empty, undefined or omitted", () => {
      const context = { text: "[E123] Disk full" };
      const pattern = '"^\\[E\\d+\\]\\s*"';

      expect(render(`{{replace text ${pattern} ""}}`, context)).toBe(
        "Disk full",
      );
      expect(render(`{{replace text ${pattern} missing}}`, context)).toBe(
        "Disk full",
      );
      expect(render(`{{replace text ${pattern}}}`, context)).toBe("Disk full");
    });

    it.each([null, undefined])("should treat %s as an empty string", (text) => {
      expect(render('{{replace text "a" "x"}}', { text })).toBe("");
    });

    it("should accept non-string input", () => {
      expect(render('{{replace text "0" "1"}}', { text: 500 })).toBe("511");
    });

    it("should still HTML-escape the result", () => {
      expect(render('{{replace text "a" "<b>"}}', { text: "a" })).toBe(
        "&lt;b&gt;",
      );
    });

    it.each([
      ["pattern", '{{replace text "(" "x"}}'],
      ["flags", '{{replace text "a" "x" "invalid"}}'],
      ["undefined pattern", '{{replace text missing "x"}}'],
      ["omitted pattern", "{{replace text}}"],
    ])("should warn and return the text for invalid %s", (_, template) => {
      const warn = jest.spyOn(Logger, "warn").mockImplementation();

      expect(render(template, { text: "a (b)" })).toBe("a (b)");
      expect(warn).toHaveBeenCalledTimes(1);
    });
  });
});
