import { act } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import '@/i18n';
import { render, screen } from '@/test/test-utils';
import { AppraisalProvider } from '../../context/AppraisalContext';
import { useReportPreviewStore } from '../../store/reportPreviewStore';
import ReportPreviewTab from './ReportPreviewTab';

const renderPreview = (allowGenerate?: boolean) =>
  render(
    <AppraisalProvider
      value={{
        appraisal: { appraisalId: 'A-none', requestId: 'R-none' },
        isLoading: false,
        isError: false,
        error: null,
      }}
    >
      <ReportPreviewTab allowGenerate={allowGenerate} />
    </AppraisalProvider>,
  );

describe('ReportPreviewTab', () => {
  beforeEach(() => useReportPreviewStore.setState({ previews: new Map() }));

  it('invites a preview to be generated, with the button', () => {
    renderPreview();
    expect(screen.getByText(/Generate a preview of the appraisal book/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Generate preview' })).toBeInTheDocument();
  });

  it('says there is no preview yet, without a button, where it may only show the book', () => {
    renderPreview(false);
    expect(screen.getByText('No book preview yet')).toBeInTheDocument();
    expect(screen.queryByText(/Generate a preview of the appraisal book/)).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Generate preview' })).not.toBeInTheDocument();
  });

  it('shows the PDF straight from the inline download URL', () => {
    const pdfUrl = 'https://api.invalid/reports/jobs/job-1/download/book.pdf?inline=true';
    act(() =>
      useReportPreviewStore.setState({
        previews: new Map([['A-none', { status: 'ready', pdfUrl }]]),
      }),
    );
    renderPreview();
    expect(screen.getByTitle('Appraisal Book Preview')).toHaveAttribute('src', pdfUrl);
  });
});
