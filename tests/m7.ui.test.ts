import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { ErrorBoundary } from '@/components/ErrorBoundary';
import { RestClock } from '@/components/RestClock';

describe('error boundary', () => {
  it('passes its children through while nothing is wrong', () => {
    expect(renderToStaticMarkup(createElement(ErrorBoundary, null, createElement('p', null, 'fine')))).toBe('<p>fine</p>');
  });
  it('after a crash it says what happened, offers Go home and Save a backup, and logs the error', () => {
    const boundary = new ErrorBoundary({ children: createElement('p', null, 'child') });
    boundary.state = ErrorBoundary.getDerivedStateFromError(new Error('boom'));
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    boundary.componentDidCatch(new Error('boom'), { componentStack: '\n at X' });
    expect(spy).toHaveBeenCalled();
    spy.mockRestore();
    const html = renderToStaticMarkup(boundary.render() as ReturnType<typeof createElement>);
    expect(html).toContain('Something went wrong on this screen');
    expect(html).toContain('Go home');
    expect(html).toContain('Save a backup');
    expect(html).toContain('boom');
    expect(html).not.toContain('child');
  });
});

describe('rest clock', () => {
  it('counts towards the chosen rest length, then says it is over', () => {
    expect(renderToStaticMarkup(createElement(RestClock, { sinceMs: 45_000, restSeconds: 120 }))).toContain('Rest 0:45 of 2:00');
    expect(renderToStaticMarkup(createElement(RestClock, { sinceMs: 119_000, restSeconds: 120 }))).toContain('Rest 1:59 of 2:00');
    expect(renderToStaticMarkup(createElement(RestClock, { sinceMs: 120_000, restSeconds: 120 }))).toContain('Rest over · 2:00');
    expect(renderToStaticMarkup(createElement(RestClock, { sinceMs: 61_000, restSeconds: 60 }))).toContain('Rest over');
  });
  it('shows nothing before the first set', () => {
    expect(renderToStaticMarkup(createElement(RestClock, { sinceMs: null, restSeconds: 120 }))).toBe('<span></span>');
  });
});
