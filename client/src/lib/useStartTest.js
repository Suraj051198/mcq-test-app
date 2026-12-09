import { useState } from 'react';
import { useNavigate } from 'react-router';
import { api } from './api';

/**
 * The only way a new test is started: POST /test/start (which returns the
 * running attempt instead if there is one), then open the test page.
 */
export function useStartTest() {
  const navigate = useNavigate();
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState('');

  const start = async () => {
    setStarting(true);
    setError('');
    try {
      await api('/test/start', { method: 'POST' });
      navigate('/test');
    } catch (err) {
      setError(err.message);
      setStarting(false);
    }
  };

  return { start, starting, error };
}
