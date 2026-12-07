import { describe, expect, it } from 'vitest';
import '@/i18n';
import { render, screen } from '@/test/test-utils';
import AgendaForm from './AgendaForm';

describe('AgendaForm character counter', () => {
  it('counts the saved text on first render', () => {
    render(
      <AgendaForm
        meetingId="m1"
        editable
        previousEndedMeetingNo={null}
        initialValues={{
          agendaCertifyMinutes: 'x'.repeat(1234),
          agendaChairmanInformed: null,
          agendaOthers: '',
        }}
      />,
    );
    expect(screen.getByText('1,234/2,000')).toBeTruthy();
    expect(screen.getAllByText('0/2,000')).toHaveLength(2);
  });

  it('links each label to its textarea', () => {
    render(
      <AgendaForm
        meetingId="m1"
        editable
        previousEndedMeetingNo={null}
        initialValues={{ agendaCertifyMinutes: '', agendaChairmanInformed: null, agendaOthers: '' }}
      />,
    );
    expect(screen.getByLabelText('Certify the Minutes of the Previous Meeting').tagName).toBe(
      'TEXTAREA',
    );
  });
});
