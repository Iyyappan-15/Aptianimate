import { supabase } from '../lib/supabase.js';

export const aptitudeService = {
  /**
   * Bulk insert questions into the aptitude_questions table.
   * Useful for initial data ingestion.
   * @param {Array} questions Array of question objects
   * @returns {Object} { data, error }
   */
  async ingestQuestions(questions) {
    if (!supabase) throw new Error("Supabase client is not initialized.");
    
    // Postgres lowercases column names by default, so 'correctAnswer' is 'correctanswer' in DB
    const formattedQuestions = questions.map(q => {
      const { correctAnswer, ...rest } = q;
      return { ...rest, correctanswer: correctAnswer };
    });

    const { data, error } = await supabase
      .from('aptitude_questions')
      .upsert(formattedQuestions, { onConflict: 'id' }); // Use upsert to avoid duplicate key errors on re-runs
      
    if (error) {
      console.error("Error ingesting questions:", error);
      throw error;
    }
    return { data };
  },

};
