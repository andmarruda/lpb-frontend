import { safeUrl } from '../sanitize.js';
import { h } from '../vnode.js';
import type { WidgetRenderer } from './context.js';

const INPUT_TYPES = new Set(['text', 'email', 'tel', 'url', 'number', 'date']);

/**
 * The form posts to an endpoint of the application. With method post the
 * behaviour submits it with fetch (JSON) and shows the success message.
 */
export const form: WidgetRenderer = (c, ctx) =>
  h('form', { class: 'lpb-form', action: safeUrl(c.action), method: c.method === 'get' ? 'get' : 'post', 'data-lpb': 'form', 'data-success': c.success_message ?? '', novalidate: false },
    (c.fields ?? []).map((field: any) => {
      const id = ctx.uid(`field-${field.name}`);
      const common = { id, name: field.name, required: !!field.required, placeholder: field.placeholder ?? undefined };
      const label = field.label ? h('label', { for: id, class: 'lpb-form__label' }, field.label, field.required ? h('span', { class: 'lpb-form__required', 'aria-hidden': 'true' }, ' *') : null) : null;
      const options: string[] = field.options ?? [];

      if (field.type === 'checkbox' || field.type === 'radio') {
        const choices = options.length ? options : [field.label ?? field.name];
        return h('fieldset', { class: 'lpb-form__field lpb-form__field--choices' },
          field.label && options.length ? h('legend', { class: 'lpb-form__label' }, field.label) : null,
          choices.map((option, i) => h('label', { class: 'lpb-form__choice' },
            h('input', { type: field.type, name: field.type === 'checkbox' && options.length ? `${field.name}[]` : field.name, value: option, id: `${id}-${i}`, required: field.type === 'radio' && !!field.required }), h('span', null, option))));
      }

      const control = field.type === 'textarea'
        ? h('textarea', { ...common, class: 'lpb-form__control', rows: 5 })
        : field.type === 'select'
          ? h('select', { ...common, class: 'lpb-form__control' }, field.placeholder ? h('option', { value: '' }, field.placeholder) : null, options.map((o) => h('option', { value: o }, o)))
          : h('input', { ...common, type: INPUT_TYPES.has(field.type) ? field.type : 'text', class: 'lpb-form__control' });
      return h('div', { class: 'lpb-form__field' }, label, control);
    }),
    h('div', { class: 'lpb-form__actions' }, h('button', { type: 'submit', class: 'lpb-button lpb-button--primary lpb-button--md' }, c.submit_text ?? 'Send')),
    h('p', { class: 'lpb-form__message', role: 'status', 'aria-live': 'polite', hidden: true }));
