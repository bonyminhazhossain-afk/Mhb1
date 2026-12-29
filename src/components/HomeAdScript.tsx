import { useEffect } from 'react';

const SCRIPT_ID = 'home-ad-script';
const SCRIPT_SRC = 'https://bicea.org/14/2ca7eef5881cdf81ecaa6e44df88f9c0';

export function HomeAdScript() {
  useEffect(() => {
    if (document.getElementById(SCRIPT_ID)) return;
    const script = document.createElement('script');
    script.id = SCRIPT_ID;
    script.setAttribute('data-cfasync', 'false');
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onerror = () => {
      script.remove();
    };
    document.body.appendChild(script);

    return () => {
      script.onerror = null;
      script.remove();
    };
  }, []);

  return null;
}
