export default {
  redis: {
    client: {
      clientFrontEnd: process.env.REDIS_FE_URL,
      clientFrontEndSub: process.env.REDIS_FE_URL + '_subscribe',
      clientFrontEndPub: process.env.REDIS_FE_URL + '_publish'
    }
  },

};
