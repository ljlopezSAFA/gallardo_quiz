// Conexión entre la pantalla principal y los móviles.
// Usa servidores MQTT públicos y gratuitos (varios a la vez, por si alguno falla o la red bloquea su puerto; los dos últimos van por el 443). Los mensajes van cifrados con el código de la sala.
{
const SERVIDORES=window.SERVIDORES||['wss://broker.emqx.io:8084/mqtt','wss://broker.hivemq.com:8884/mqtt','wss://test.mosquitto.org:8081/mqtt','wss://mqtt.eclipseprojects.io:443/mqtt','wss://public:public@public.cloud.shiftr.io:443'];
const txt=new TextEncoder(),des=new TextDecoder();
const huella=t=>crypto.subtle.digest('SHA-256',txt.encode(t));
const LETRAS='ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // sin las que se confunden: I, L, O, 0, 1
window.azar=(n,l=LETRAS)=>Array.from(crypto.getRandomValues(new Uint32Array(n)),v=>l[v%l.length]).join('');
// papel: 'pantalla' o 'movil'. alRecibir(mensaje), alCambiar(servidores conectados)
window.conecta=async(codigo,papel,alRecibir,alCambiar)=>{
  const canal='quiz-familia/'+Array.from(new Uint8Array(await huella('canal:'+codigo)),b=>b.toString(16).padStart(2,'0')).join('').slice(0,28);
  const clave=await crypto.subtle.importKey('raw',await huella('clave:'+codigo),'AES-GCM',false,['encrypt','decrypt']);
  const oigo=canal+(papel==='pantalla'?'/m':'/p'),hablo=canal+(papel==='pantalla'?'/p':'/m');
  const avisa=()=>alCambiar?.(cs.filter(c=>c.connected).length);
  const cs=SERVIDORES.map(u=>{
    const c=mqtt.connect(u,{clientId:'qf'+azar(14),clean:true,keepalive:20,reconnectPeriod:2500,connectTimeout:9000,queueQoSZero:false});
    c.on('connect',()=>c.subscribe(oigo,{qos:0},avisa));
    for(const e of['close','offline'])c.on(e,()=>setTimeout(avisa));
    c.on('error',()=>{});
    c.on('message',async(_,m)=>{
      try{
        const b=Uint8Array.from(atob(m.toString()),x=>x.charCodeAt(0));
        alRecibir(JSON.parse(des.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:b.slice(0,12)},clave,b.slice(12)))));
      }catch{} // mensaje ajeno o estropeado: se ignora
    });
    return c;
  });
  return{
    async envia(o){
      const iv=crypto.getRandomValues(new Uint8Array(12)),d=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},clave,txt.encode(JSON.stringify(o))));
      let s='';for(const v of iv)s+=String.fromCharCode(v);for(const v of d)s+=String.fromCharCode(v);
      const m=btoa(s);for(const c of cs)if(c.connected)c.publish(hablo,m,{qos:0});
    },
    cierra(){for(const c of cs)c.end(true)}
  };
};
// Evita que la pantalla se apague durante la partida
let luz;const enciende=async()=>{try{if(document.visibilityState==='visible')luz=await navigator.wakeLock?.request('screen')}catch{}};
window.despierta=()=>{enciende();document.addEventListener('visibilitychange',enciende)};
}
