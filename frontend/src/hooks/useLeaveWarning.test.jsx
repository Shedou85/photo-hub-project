import { afterEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { useLeaveWarning } from './useLeaveWarning';

const followed = vi.fn((e) => e.preventDefault());
function Page({ isActive }) {
  useLeaveWarning(isActive, 'Leave?');
  return (
    <>
      <a href="/other" onClick={followed}>Other</a>
      <a href="blob:x" download onClick={followed}>File</a>
    </>
  );
}
const closePage = () => {
  const event = new Event('beforeunload', { cancelable: true });
  window.dispatchEvent(event);
  return event.defaultPrevented;
};
afterEach(() => { vi.restoreAllMocks(); followed.mockClear(); });

it('asks before leaving only while it is active', () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
  const { rerender } = render(<Page isActive />);
  expect(closePage()).toBe(true);
  fireEvent.click(screen.getByText('Other'));
  expect(confirm).toHaveBeenCalledWith('Leave?');
  expect(followed).not.toHaveBeenCalled();
  fireEvent.click(screen.getByText('File'));
  expect(confirm).toHaveBeenCalledOnce();
  followed.mockClear();

  confirm.mockReturnValue(true);
  fireEvent.click(screen.getByText('Other'));
  expect(followed).toHaveBeenCalledOnce();

  confirm.mockClear();
  rerender(<Page isActive={false} />);
  expect(closePage()).toBe(false);
  fireEvent.click(screen.getByText('Other'));
  expect(confirm).not.toHaveBeenCalled();
});
