// 所有图标均使用本地矢量路径，在离线版和源码版中保持一致。
const WvIcon={
  props:['name'],
  setup(props){
    const d={
      database:"M3 6a9 3.5 0 1 0 18 0 9 3.5 0 1 0-18 0M3 6v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0",
      download:"M12 3v12m-5-5 5 5 5-5M3 15v5h18v-5",
      layers:'M2 7 12 2 22 7 12 12Z M2 12l10 5 10-5 M2 17l10 5 10-5',
      box:'M3 7l9-5 9 5v10l-9 5-9-5ZM3 7l9 5 9-5M12 12v10M7.5 4.5l9 5v4',
      jobs:'M8 5H5v17h14V5h-3M8 3h8v4H8zM8 12h8m-8 5h6',
      enter:'M8 3H3v5M16 3h5v5M3 16v5h5M21 16v5h-5',
      exit:'M3 8h5V3M21 8h-5V3M8 21v-5H3M16 21v-5h5',
      gauge:'M4 19a10 10 0 1 1 16 0Z M13 13l4-5M12 5v1M5 12h1m12 0h1M7 8l-1-1M10.5 14.5a1.5 1.5 0 1 0 3 0a1.5 1.5 0 1 0-3 0',
      bars:'M3 20.5h18M5 17v-6h2v6zM11 17V4h2v13zM17 17V8h2v9z',
      in:'M12 2v11m-4-4 4 4 4-4M7 5H5l-3 9v6h20v-6l-3-9h-2M2 14h5l2 3h6l2-3h5',
      out:'M12 13V2M8 6l4-4 4 4M7 5H5l-3 9v6h20v-6l-3-9h-2M2 14h5l2 3h6l2-3h5',
      lift:'M2 16v-5h4V4h6l3 7v5M6 11h9M17 3v14h5M8 17.5a2.5 2.5 0 1 0-5 0a2.5 2.5 0 1 0 5 0M15 18a2 2 0 1 0-4 0a2 2 0 1 0 4 0M8 17h3',
      map:'M2 6l7-3 6 3 7-3v15l-7 3-6-3-7 3zM9 3v15m6 3V6',
      play:'M6 4.5v15L20 12Z',pause:'M6 4h3v16H6zM15 4h3v16h-3z',
      add:'M12 4v16m-8-8h16',target:'M20 12a8 8 0 1 1-16 0 8 8 0 1 1 16 0M12 1v5m0 12v5M1 12h5m12 0h5M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
      mouse:'M5 9a7 7 0 0 1 14 0v6a7 7 0 0 1-14 0zM12 6v4',
      hide:'M3 4h18v16H3zM8 4v16M16 4v16',reset:'M3 4v6h6M3 10a9 9 0 1 1 2 8',
      quality:'M2 4h20v13H2zM12 17v3m-5 0h10M6 9V8h2m8 5h2v-1',
      walk:'M16 4a2 2 0 1 1-4 0 2 2 0 1 1 4 0M6 12l2-4 4-1 4 5 4 1M12 7l-2 7-2 5-4 2m6-7 5 2 1 6',
      arrow:'M3 12h18m-6-6 6 6-6 6',chev:'M9 6l6 6-6 6',close:'M5 5l14 14M5 19 19 5',
      check:'M4 12l5 5L20 6',search:'M18 10.5a7.5 7.5 0 1 0-15 0 7.5 7.5 0 1 0 15 0M16 16l5 5',
      focus:'M3 8V4h5m8 0h5v4M3 16v4h5m8 0h5v-4M8 12a4 4 0 0 1 8 0 4 4 0 0 1-8 0',
      up:'M5 15l7-7 7 7',down:'M5 9l7 7 7-7',speed:'M4 6l6 6-6 6M13 6l6 6-6 6'
    }
    return ()=>Vue.h('svg',{class:'ico '+props.name,viewBox:'0 0 24 24','aria-hidden':true},[Vue.h('path',{d:d[props.name]})])
  }
}
