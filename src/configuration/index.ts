export default {
  redis:{
    client:{
     clientFrontEndSub:process.env.REDIS_FE_URL +'_subscribe',
     clientFrontEndPub:process.env.REDIS_FE_URL +'_publish'
    }
 },
 
};
