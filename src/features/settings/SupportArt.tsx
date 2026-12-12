import { useId } from 'react'

export const PhysicalGrimoire = () => {
  const pages = useId()
  const leaf = useId()
  const hatching = useId()
  return (
    <svg aria-hidden viewBox="0 0 112 100">
      <defs>
        <linearGradient id={pages} x1="0" x2="1" y1="0" y2="0">
          <stop stopColor="#f8dfaf"/><stop offset=".2" stopColor="#fff5db"/><stop offset=".41" stopColor="#f4e3bf"/>
          <stop offset=".496" stopColor="#c59d7c"/><stop offset=".53" stopColor="#e0bf98"/><stop offset=".72" stopColor="#fff2cd"/>
          <stop offset=".94" stopColor="#faeac7"/><stop offset="1" stopColor="#ebc799"/>
        </linearGradient>
        <linearGradient id={leaf} x1="0" y1="0" x2=".95" y2=".6">
          <stop stopColor="#fff8df"/><stop offset=".68" stopColor="#f7e2bb"/><stop offset="1" stopColor="#ca976e"/>
        </linearGradient>
        <pattern id={hatching} width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
          <path d="M1 0V3" stroke="#43202a" strokeWidth=".85"/>
        </pattern>
      </defs>
      <g strokeLinecap="round" strokeLinejoin="round" transform="rotate(-7 56 52)">
        <path d="M5 80Q34 80 46 86T66 86Q84 81 108 80Q98 88 71 89Q56 99 37 88T5 80" fill="#421724" opacity=".14"/>
        <g fill="#521129" stroke="#39151f" strokeWidth="2.6">
          <path d="M8 24L48 25Q56 28 64 25L103 24L108 76Q109 80 104 80Q76 80 66 84Q56 93 46 84Q34 79 7 80Q3 80 4 76Z"/>
          <path d="M8 23Q36 22 56 30Q77 22 103 23L108 74Q83 73 66 79Q56 88 46 79Q26 73 4 74Z" fill="#9d273b" strokeWidth="1.8"/>
        </g>
        <path d="M6 77Q35 76 46 82M66 82Q81 77 104 77" stroke="#d56d58" strokeWidth="1.4" fill="none"/>
        <path d="M13 21C26 24 48 18 56 29C66 18 81 24 98 21L103 72C84 77 69 70 56 82C42 71 28 77 9 72Z" fill="#d9b48d" stroke="#4b1f26" strokeWidth="2.2"/>
        <path d="M9 65C25 70 43 65 56 77C70 65 86 70 102 65L103 72Q73 72 56 81Q40 73 9 72Z" fill={`url(#${hatching})`} opacity=".55"/>
        <path d="M11 70C25 74 42 68 55 79M58 78C71 68 88 73 102 70" fill="none" stroke="#83513f" strokeWidth="1.2"/>
        <path d="M14 15C29 20 44 14 56 25C68 14 83 21 97 15L101 67C85 73 70 66 56 77C42 66 27 73 11 67Z" fill={`url(#${pages})`} stroke="#44202a" strokeWidth="2.5"/>
        <g fill="none">
          <path d="M18 20Q27 22 36 21M60 26C72 18 82 24 94 20M15 63Q29 68 39 66M65 67Q78 64 89 65M56 26V76" stroke="#a47455" strokeWidth="1.15"/>
          <path d="M51 25L52 69M61 27L60 66" stroke="#fef0ce" strokeWidth="1.7"/>
          <path d="M16 24L14 56M94 23L96 59M49 68L45 66M24 64H36" stroke="#c7906a" strokeWidth=".95"/>
        </g>
        <path d="M40 23Q45 24 51 27L52 71Q44 67 38 68Z" fill={`url(#${hatching})`} opacity=".21"/>
        <g fill="#621e2c">
          <path d="M32.3 26A6.5 6.5 0 1 0 38 35A7 7 0 0 1 32.3 26Z"/>
          <path d="M21 32l1 2.4 2 .7-2 1-.8 2-.8-2-2-1 2-.7ZM42 28l.8 1.8 1.6.7-1.6.5-.8 1.8-.6-1.8-1.6-.5 1.6-.7Z"/>
          <path d="M17 60L17 54L22 48L27 54V51L33 45L33 58H36V47H34L38 42L40 33L42 42L46 47H44V60L48 56L50 64Q37 60 17 60Z"/>
          <path d="M20 49V45H22V49M30 46V42H31V46M40 32V38" stroke="#621e2c" strokeWidth="1.2"/>
          <g fill="#ffebbc"><circle cx="40" cy="50.3" r="2.6"/><path d="M20 55H22V58H20ZM29 52H31V55H29ZM39 56Q40 53 41 56V60H39Z"/></g>
          <path d="M40 48.8V50.4L41.3 51.2" fill="none" stroke="#621e2c" strokeWidth=".85"/>
        </g>
        <path d="M64 32L78 29L77 33L76 32L72 32V44L74 44L74 46L67 47L67 45L69 45V33L65 34L64 36Z" fill="#922539"/>
        <g stroke="#643039" strokeWidth="2.15" fill="none">
          <path d="M81 31L90 30M80 37L91 36M79 43L87 42M65 53Q77 49 91 50M65 59Q76 56 90 56M66 64L77 62"/>
        </g>
        <path d="M82 68L90 67L91 88L86 84L81 90Z" fill="#a82139" stroke="#4c1823" strokeWidth="1.7"/>
        <path d="M84 70L84 82" stroke="#e48569" strokeWidth="1.3"/>
        <g opacity="0" stroke="#512531" strokeWidth="1.7">
          <animate attributeName="opacity" values="0;0;1;1;0;0" keyTimes="0;.035;.13;.8;.96;1" dur="1.2s" begin="indefinite" restart="whenNotActive" fill="freeze"/>
          <path fill={`url(#${leaf})`} d="M56 25C68 14 83 21 97 15L101 67C85 73 70 66 56 77Z">
            <animate attributeName="d" dur="1.2s" begin="indefinite" restart="whenNotActive" keyTimes="0;.12;.32;.48;.62;.85;1" values="
            M56 25C68 14 83 21 97 15L101 67C85 73 70 66 56 77Z;
            M56 25C69 13 83 20 98 11L99 65C84 72 70 66 56 77Z;
            M56 25C67 9 77 14 85 5L84 55C76 64 68 60 56 77Z;
            M56 25C56 10 54 11 53 4L54 56C55 68 56 65 56 77Z;
            M56 25C48 9 30 18 23 5L22 57C30 63 44 59 56 77Z;
            M56 25C43 13 28 20 14 14L11 66C27 71 42 66 56 77Z;
            M56 25C44 14 29 20 14 15L11 67C27 73 42 66 56 77Z"/>
          </path>
        </g>
      </g>
    </svg>
  )
}

export const Coffee = () => {
  const saucer = useId()
  const cup = useId()
  const shade = useId()
  return (
    <svg aria-hidden viewBox="0 0 112 100">
      <defs>
        <linearGradient id={cup} x1="0" x2="1" y1=".1" y2=".24">
          <stop stopColor="#64182b"/><stop offset=".18" stopColor="#aa3442"/><stop offset=".46" stopColor="#932639"/><stop offset=".88" stopColor="#70172d"/><stop offset="1" stopColor="#521425"/>
        </linearGradient>
        <linearGradient id={saucer} x1="0" x2=".95" y1="0" y2=".4">
          <stop stopColor="#fff5da"/><stop offset=".69" stopColor="#f8e0b5"/><stop offset="1" stopColor="#d5aa87"/>
        </linearGradient>
        <pattern id={shade} width="3" height="3" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
          <path d="M1 0V3" stroke="#32151c" strokeWidth="1.25"/>
        </pattern>
      </defs>
      <g strokeLinecap="round" strokeLinejoin="round" fill="none">
        <path d="M11 79Q18 89 47 93C82 96 102 87 104 79Q98 95 59 96C32 96 16 93 11 79" fill="#421724" opacity=".16"/>
        <g stroke="#45202a">
          <path d="M8 73Q20 61 53 64Q90 62 104 74C103 85 81 92 56 92C31 92 10 87 8 73Z" fill="#9d604e" strokeWidth="2.45"/>
          <path d="M8 73Q20 61 53 64Q90 62 104 74Q98 88 56 88Q18 88 8 73Z" fill={`url(#${saucer})`} strokeWidth="1.8"/>
        </g>
        <ellipse cx="56" cy="74.5" rx="36" ry="7.5" fill="#9a6446" opacity=".42"/>
        <path d="M27 81Q49 87 78 82M86 81Q93 80 96 76" stroke="#983142" strokeWidth="1.4"/>
        <path d="M18 82Q43 93 92 84Q85 93 60 92Q28 92 18 82" fill={`url(#${shade})`} opacity=".55"/>
        <path d="M72 47C85 32 102 39 100 51C98 64 84 68 70 68L73 60C86 61 95 55 92 48C90 43 82 46 76 53Z" fill="#99283e" stroke="#401521" strokeWidth="2.8"/>
        <path d="M83 42C96 37 103 49 94 57" stroke="#eea173" strokeWidth="1.6"/>
        <path d="M37 69Q48 66 64 69L64 77C56 83 41 82 36 77Z" fill="#651529" stroke="#411725" strokeWidth="2.2"/>
        <path d="M17 40C17 64 28 76 49 77C70 79 82 65 82 40Z" fill={`url(#${cup})`} stroke="#401725" strokeWidth="2.7"/>
        <path d="M79 44Q79 75 54 75Q67 70 70 48ZM19 45Q23 70 38 73L27 47Z" fill={`url(#${shade})`} opacity=".64"/>
        <path d="M24 49Q41 58 76 50M34 70Q48 77 63 71" stroke="#f4b783" strokeWidth="1.35"/>
        <path d="M26 52Q27 60 32 64M33 66L34 67" stroke="#f18f75" strokeWidth="2.3"/>
        <path d="M50 54A8.3 8.3 0 1 0 58 65A8 8 0 0 1 50 54Z" fill="#fff2d6"/>
        <path d="M57 54L58 57L61 58L58 59L57 62L56 59L53 58L56 57ZM40 56L41 58L43 59L41 60L40 62L39 60L37 59L39 58Z" fill="#ffe7bd"/>
        <ellipse cx="49.5" cy="40" rx="32.5" ry="9.5" fill={`url(#${saucer})`} stroke="#451b27" strokeWidth="2.6"/>
        <path d="M23 41C27 33 70 33 76 41Q56 52 23 41Z" fill="#512623" stroke="#672e23" strokeWidth="1.1"/>
        <path d="M29 40Q37 36 57 37M62 38Q68 38 70 40Q66 43 58 43" stroke="#c7804f" strokeWidth="1.4"/>
        <path d="M49 44C36 41 39 38 48 40C55 37 63 40 49 44Z" fill="#f3cea0"/>
        <g stroke="#421e25" strokeWidth="1.9" fill="#8a4935">
          <path d="M13 68C20 66 25 73 21 78C18 82 8 79 8 75Q8 70 13 68Z"/>
          <path d="M16 82C15 75 26 70 30 77C36 84 22 91 16 82Z"/>
          <path d="M10 72C15 76 17 70 21 76M19 84C25 84 22 77 29 77" stroke="#331623"/>
          <path d="M10 71L13 70M18 80Q19 77 22 77" stroke="#e5aa79" strokeWidth="1.2"/>
        </g>
        <g stroke="#722135" strokeWidth="2.7">
          <path d="M37 30C39 23 26 23 33 15M65 30C68 24 59 22 64 17">
            <animate attributeName="d" dur="1.5s" begin="indefinite" restart="whenNotActive" values="
              M37 30C39 23 26 23 33 15M65 30C68 24 59 22 64 17;
              M36 28C28 19 43 15 34 8M65 30C58 22 73 19 64 11;
              M31 23C40 14 24 12 33 4M68 26C75 17 62 13 71 8;
              M33 29C27 26 36 23 35 17M68 24C61 18 76 12 68 6;
              M37 30C39 23 26 23 33 15M65 30C68 24 59 22 64 17"/>
            <animate attributeName="opacity" values="1;.94;.48;.25;1" begin="indefinite" restart="whenNotActive" dur="1.5s"/>
          </path>
          <path d="M51 31C59 22 37 19 50 9">
            <animate attributeName="opacity" values="1;0;0;1" keyTimes="0;.19;.74;1" begin="indefinite" restart="whenNotActive" dur="1.5s"/>
          </path>
          <g opacity="0" stroke="#8e1835" strokeWidth="2.55">
            <animate attributeName="opacity" values="0;0;1;.92;0;0" keyTimes="0;.12;.32;.61;.83;1" begin="indefinite" restart="whenNotActive" dur="1.5s"/>
            <animateTransform attributeName="transform" type="translate" values="0 20;0 13;0 2;-1 -3" keyTimes="0;.24;.68;1" begin="indefinite" restart="whenNotActive" dur="1.5s"/>
            <path d="M51 17C48 14 41 10 43 7C45 3 50 5 51 9C54 3 60 4 59 9Q58 13 51 17Z"/>
          </g>
        </g>
      </g>
    </svg>
  )
}
