export default {
  sbHashKey: 'sb_hash_set',
  mnHashKey: 'mn_hash_set',
  redis: {
    client: {
      clientBackend: 'REDIS_BE',
      clientFrontEnd: process.env.REDIS_FE_URL,
      clientFrontEndSub: process.env.REDIS_FE_URL + '_subscribe',
      clientFrontEndPub: process.env.REDIS_FE_URL + '_publish'
    }
  },
};
